// Modo alojado: un servidor HTTP con UNA dirección de conector para todos.
// La app de IA (Claude u otra) la añade, abre el inicio de sesión del correo
// (OAuth 2.1 con PKCE y registro dinámico de clientes) y guarda la credencial.
//
//   GET  /                         portada con la dirección del conector
//   POST /mcp                      endpoint MCP (Streamable HTTP, sin estado, Bearer)
//   GET  /.well-known/...          metadatos OAuth (RFC 9728 y RFC 8414)
//   POST /register                 registro dinámico de clientes (RFC 7591)
//   GET/POST /authorize            inicio de sesión del correo
//   POST /token                    canje del código y renovación
//   POST /crear, /c/<token>/mcp    modo anterior (URL personal), para clientes sin OAuth
//
// No hay base de datos: clientes, códigos y credenciales son tokens cifrados.
//
// Debe publicarse siempre detrás de HTTPS.
import http from 'node:http';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { loadConfig } from './config.js';
import { buildServer } from './server.js';
import { listFolders } from './mail.js';
import { sealToken, openToken } from './token.js';
import { renderPage, renderLogin, renderNotice } from './page.js';

const SECRET = process.env.MCP_SECRET || '';
const PORT = Number.parseInt(process.env.PORT, 10) || 3000;
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/+$/, '');
// Si PUBLIC_URL lleva ruta (https://mcp.dominio.com/webmail), el servicio vive en
// esa subcarpeta y el mismo dominio puede alojar otras herramientas.
let BASE_PATH = '';
try {
  if (PUBLIC_URL) BASE_PATH = new URL(PUBLIC_URL).pathname.replace(/\/+$/, '');
} catch {
  BASE_PATH = '';
}
const ALLOW_PRIVATE = process.env.ALLOW_PRIVATE_HOSTS === 'true';
const MAX_BODY = 1024 * 1024;

if (SECRET.length < 32) {
  console.error('Define MCP_SECRET con al menos 32 caracteres aleatorios antes de arrancar.');
  process.exit(1);
}

function configFromToken(data) {
  // Los puertos y TLS pueden fijarse a nivel de servidor; el resto viene del token.
  const { IMAP_PORT, IMAP_SECURE, SMTP_PORT, SMTP_SECURE, MAIL_TLS_REJECT_UNAUTHORIZED } = process.env;
  return loadConfig({
    IMAP_PORT, IMAP_SECURE, SMTP_PORT, SMTP_SECURE, MAIL_TLS_REJECT_UNAUTHORIZED,
    MAIL_USER: data.u,
    MAIL_PASSWORD: data.p,
    MAIL_HOST: data.h || '',
    MAIL_FROM_NAME: data.n || '',
    MAIL_READ_ONLY: data.r ? 'true' : 'false',
  });
}

function isPrivateAddress(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127);
  }
  const v6 = ip.toLowerCase();
  return v6 === '::1' || v6 === '::' || v6.startsWith('fc') || v6.startsWith('fd') ||
    v6.startsWith('fe80') || v6.startsWith('::ffff:');
}

// Evita que el servidor se use para alcanzar equipos de la red interna.
async function assertPublicHost(host) {
  if (ALLOW_PRIVATE) return;
  const addresses = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true });
  if (!addresses.length || addresses.some((a) => isPrivateAddress(a.address))) {
    throw new Error(`El servidor de correo "${host}" no es una dirección pública válida.`);
  }
}

// Límite simple por IP para la creación de URLs (frena pruebas de contraseñas).
const attempts = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const recent = (attempts.get(ip) || []).filter((t) => now - t < 15 * 60 * 1000);
  recent.push(now);
  attempts.set(ip, recent);
  if (attempts.size > 5000) attempts.clear();
  return recent.length > 20;
}

function clientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  return (forwarded ? String(forwarded).split(',')[0].trim() : '') || req.socket.remoteAddress || '';
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error('Petición demasiado grande.'));
        req.destroy();
      } else chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept, Mcp-Protocol-Version, Mcp-Session-Id',
  'Access-Control-Expose-Headers': 'WWW-Authenticate',
};

function send(res, status, body, type = 'application/json', extra = {}) {
  res.writeHead(status, {
    ...extra,
    'Content-Type': `${type}; charset=utf-8`,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

function baseUrl(req) {
  if (PUBLIC_URL) return PUBLIC_URL;
  const proto = req.headers['x-forwarded-proto'] || 'http';
  return `${proto}://${req.headers.host}`;
}

// Correos gratuitos que no usan un servidor mail.<dominio> ni contraseña normal.
const WEBMAIL_PROVIDERS = /^(gmail|googlemail|outlook|hotmail|live|msn|yahoo|ymail|icloud|me|proton|protonmail)\.[a-z.]+$/;

// Traduce el fallo técnico a algo que la persona pueda resolver sola.
function explainFailure(err, host) {
  const code = err?.code || '';
  const msg = String(err?.message || '');
  if (err?.authenticationFailed) {
    return {
      code: 'auth',
      error: 'El servidor de correo no aceptó ese correo o esa contraseña. Usa la contraseña del buzón (la misma del webmail), no la de tu panel de hosting.',
    };
  }
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN' || /no es una dirección pública/.test(msg)) {
    return {
      code: 'host',
      error: `No encontramos el servidor de correo «${host}». Escribe abajo el nombre correcto: aparece en tu hosting, en la configuración de la cuenta de correo (servidor entrante o IMAP).`,
    };
  }
  if (['ETIMEDOUT', 'ECONNREFUSED', 'ECONNRESET', 'EHOSTUNREACH', 'ENETUNREACH'].includes(code) || /timeout|timed out/i.test(msg)) {
    return {
      code: 'host',
      error: `El servidor «${host}» no respondió por el puerto seguro de correo (IMAP 993). Revisa el nombre del servidor o consulta con tu proveedor de hosting.`,
    };
  }
  if (/certificate|self.signed|altnames/i.test(msg) || /^(CERT_|ERR_TLS|DEPTH_ZERO|UNABLE_TO_VERIFY)/.test(code)) {
    return {
      code: 'host',
      error: `El certificado de seguridad de «${host}» no es válido para ese nombre. Prueba con el nombre de servidor que te dio tu hosting (suele verse en la configuración de la cuenta de correo).`,
    };
  }
  return { code: 'host', error: `No pudimos conectar con «${host}». Revisa el nombre del servidor de correo e inténtalo otra vez.` };
}

// Comprueba que el buzón acepte esas credenciales. Devuelve { data } o { error, code }.
async function checkMailbox(input) {
  const email = String(input.email || '').trim();
  const password = String(input.password || '');
  const host = String(input.host || '').trim();
  if (!email.includes('@') || !password) {
    return { code: 'email', error: 'Indica tu correo y tu contraseña.' };
  }
  const domain = email.split('@').pop().toLowerCase();
  if (!host && WEBMAIL_PROVIDERS.test(domain)) {
    return {
      code: 'unsupported',
      error: `Este conector todavía no funciona con cuentas de ${domain}. Sirve para el correo de tu propio dominio (el de tu hosting), por ejemplo tu@tuempresa.com.`,
    };
  }
  const data = { u: email, p: password, h: host, n: String(input.name || '').trim(), r: input.readOnly ? 1 : 0 };
  const config = configFromToken(data);
  try {
    await assertPublicHost(config.imap.host);
    // Solo se entrega la URL si el buzón acepta esas credenciales.
    await listFolders(config);
  } catch (err) {
    return explainFailure(err, config.imap.host);
  }
  return { data, host: config.imap.host };
}

async function handleCreate(req, res) {
  if (rateLimited(clientIp(req))) {
    return send(res, 429, { error: 'Demasiados intentos. Espera unos minutos.' });
  }
  let input;
  try {
    input = JSON.parse(await readBody(req));
  } catch {
    return send(res, 400, { error: 'Datos no válidos.' });
  }
  const result = await checkMailbox(input);
  if (!result.data) return send(res, 400, result);
  send(res, 200, { url: `${baseUrl(req)}/c/${sealToken(SECRET, result.data)}/mcp`, host: result.host });
}

// ───── Inicio de sesión estándar para conectores (OAuth 2.1) ─────
const now = () => Math.floor(Date.now() / 1000);
const sha = (v) => crypto.createHash('sha256').update(v).digest('base64url');
const ACCESS_TTL = 60 * 60; // 1 hora; la app renueva sola con el refresh token
const CODE_TTL = 5 * 60;
const MAX_ACCOUNTS = 8; // correos por conector
const usedCodes = new Map(); // huella del código -> vencimiento (un solo uso)

function oauthMetadata(base) {
  return {
    issuer: base,
    authorization_endpoint: `${base}/authorize`,
    token_endpoint: `${base}/token`,
    registration_endpoint: `${base}/register`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    scopes_supported: ['mail'],
  };
}

// Cada correo adicional usa su propia dirección (/mcp/ventas, /mcp/soporte…):
// las apps de IA no dejan añadir dos veces la misma.
const MCP_PATH = /^\/mcp(?:\/[A-Za-z0-9][A-Za-z0-9_-]{0,39})?\/?$/;

function resourceMetadata(base, pathname = '') {
  let rest = pathname.replace(/^\/\.well-known\/oauth-protected-resource/, '');
  if (BASE_PATH && rest.startsWith(BASE_PATH)) rest = rest.slice(BASE_PATH.length);
  rest = rest.replace(/\/+$/, '');
  return {
    resource: `${base}${MCP_PATH.test(rest) ? rest : '/mcp'}`,
    authorization_servers: [base],
    bearer_methods_supported: ['header'],
    scopes_supported: ['mail'],
  };
}

// https siempre; http solo en el propio equipo; esquemas de apps de escritorio sí.
function validRedirect(uri) {
  if (typeof uri !== 'string' || uri.length > 600) return false;
  let u;
  try {
    u = new URL(uri);
  } catch {
    return false;
  }
  if (u.hash) return false;
  if (u.protocol === 'https:') return true;
  if (u.protocol === 'http:') return ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  return !['javascript:', 'data:', 'file:', 'vbscript:', 'about:', 'blob:', 'ftp:'].includes(u.protocol);
}

async function handleRegister(req, res) {
  if (rateLimited(`reg:${clientIp(req)}`)) return send(res, 429, { error: 'temporarily_unavailable' }, 'application/json', CORS);
  let input;
  try {
    input = JSON.parse(await readBody(req));
  } catch {
    return send(res, 400, { error: 'invalid_client_metadata', error_description: 'JSON no válido.' }, 'application/json', CORS);
  }
  const uris = Array.isArray(input.redirect_uris) ? input.redirect_uris : [];
  if (!uris.length || uris.length > 10 || !uris.every(validRedirect)) {
    return send(res, 400, { error: 'invalid_redirect_uri', error_description: 'redirect_uris no válidas.' }, 'application/json', CORS);
  }
  const name = String(input.client_name || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 60);
  const clientId = sealToken(SECRET, { t: 'cl', ru: uris, n: name });
  send(res, 201, {
    client_id: clientId,
    client_id_issued_at: now(),
    client_name: name || undefined,
    redirect_uris: uris,
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    token_endpoint_auth_method: 'none',
  }, 'application/json', CORS);
}

// Valida la petición de autorización. Si el cliente o la dirección de retorno
// no son de fiar, NO se redirige: se muestra un aviso.
function parseAuthRequest(q) {
  const client = openToken(SECRET, q.client_id || '');
  if (!client || client.t !== 'cl') return { fatal: 'La aplicación que intenta conectarse no está registrada en este servicio. Vuelve a añadir el conector desde tu aplicación de IA.' };
  const redirectUri = q.redirect_uri || (client.ru.length === 1 ? client.ru[0] : '');
  if (!client.ru.includes(redirectUri)) return { fatal: 'La dirección de retorno no coincide con la que registró la aplicación. Por seguridad no continuamos.' };
  const back = (error, description) => {
    const u = new URL(redirectUri);
    u.searchParams.set('error', error);
    u.searchParams.set('error_description', description);
    if (q.state) u.searchParams.set('state', q.state);
    return { redirect: u.toString() };
  };
  if (q.response_type !== 'code') return back('unsupported_response_type', 'Solo se admite response_type=code.');
  if (!q.code_challenge || (q.code_challenge_method || 'plain') !== 'S256') return back('invalid_request', 'Se requiere PKCE con S256.');
  const u = new URL(redirectUri);
  return {
    client,
    redirectUri,
    returnTo: u.protocol.startsWith('http') ? u.host : `la aplicación (${u.protocol.replace(':', '')})`,
    hidden: {
      client_id: q.client_id, redirect_uri: redirectUri, response_type: 'code', state: q.state || '',
      code_challenge: q.code_challenge, code_challenge_method: 'S256', scope: q.scope || '', resource: q.resource || '',
    },
  };
}

function htmlHeaders() {
  // La pantalla de inicio de sesión no debe poder incrustarse en otra web.
  return { 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "frame-ancestors 'none'" };
}

async function handleAuthorize(req, res, url) {
  const isPost = req.method === 'POST';
  const form = isPost ? Object.fromEntries(new URLSearchParams(await readBody(req))) : {};
  const q = isPost ? form : Object.fromEntries(url.searchParams);
  const auth = parseAuthRequest(q);
  if (auth.fatal) return send(res, 400, renderNotice('No se pudo iniciar la conexión', auth.fatal), 'text/html', htmlHeaders());
  if (auth.redirect) return send(res, 302, '', 'text/plain', { Location: auth.redirect });
  const view = (extra = {}) => renderLogin({
    action: `${BASE_PATH}/authorize`,
    clientName: auth.client.n || 'Tu aplicación de IA',
    returnTo: auth.returnTo,
    hidden: auth.hidden,
    ...extra,
  });
  // Correos ya comprobados en esta misma ventana: viajan cifrados en el formulario.
  const carried = openToken(SECRET, form.acc || '');
  let accounts = carried && carried.t === 'ac' && carried.e > now() && Array.isArray(carried.l) ? carried.l : [];
  const page = (status, extra = {}) => send(res, status, view({
    added: accounts.map((a) => ({ email: a.u, readOnly: Boolean(a.r) })),
    hidden: { ...auth.hidden, acc: accounts.length ? sealToken(SECRET, { t: 'ac', l: accounts, e: now() + 30 * 60 }) : '' },
    ...extra,
  }), 'text/html', htmlHeaders());
  if (!isPost) return page(200);

  const step = ['finish', 'more', 'done'].includes(form.step) ? form.step : 'finish';
  const values = { email: String(form.email || '').trim(), host: String(form.host || '').trim(), name: String(form.name || '').trim(), readOnly: Boolean(form.readOnly) };
  if (step === 'done' && !accounts.length) return page(400, { values, error: 'Agrega al menos un correo para continuar.' });
  if (step !== 'done') {
    if (rateLimited(clientIp(req))) return page(429, { values, error: 'Demasiados intentos. Espera unos minutos y vuelve a probar.' });
    const same = (a) => a.u.toLowerCase() === values.email.toLowerCase();
    if (!accounts.some(same) && accounts.length >= MAX_ACCOUNTS) {
      return page(400, { values, error: `Puedes conectar hasta ${MAX_ACCOUNTS} correos en un mismo conector.` });
    }
    const result = await checkMailbox({ ...values, password: form.password });
    if (!result.data) {
      const focus = result.code === 'host' ? 'host' : result.code === 'auth' ? 'password' : 'email';
      return page(400, { values, error: result.error, focus });
    }
    // Si repite un correo, se queda con los datos más recientes.
    accounts = [...accounts.filter((a) => !same(a)), result.data];
    if (step === 'more') return page(200, { notice: `${result.data.u} quedó agregado. Escribe el siguiente correo.` });
  }
  const data = accounts.length === 1 ? accounts[0] : accounts;
  const code = sealToken(SECRET, { t: 'co', d: data, ch: q.code_challenge, ci: sha(q.client_id), ru: auth.redirectUri, e: now() + CODE_TTL });
  const back = new URL(auth.redirectUri);
  back.searchParams.set('code', code);
  if (q.state) back.searchParams.set('state', q.state);
  send(res, 302, '', 'text/plain', { Location: back.toString() });
}

function issueTokens(data, clientHash) {
  return {
    access_token: sealToken(SECRET, { t: 'at', d: data, e: now() + ACCESS_TTL }),
    token_type: 'Bearer',
    expires_in: ACCESS_TTL,
    refresh_token: sealToken(SECRET, { t: 'rt', d: data, ci: clientHash }),
    scope: 'mail',
  };
}

async function handleToken(req, res) {
  const raw = await readBody(req);
  let p;
  try {
    p = (req.headers['content-type'] || '').includes('json') ? JSON.parse(raw) : Object.fromEntries(new URLSearchParams(raw));
  } catch {
    p = {};
  }
  const deny = (description) => send(res, 400, { error: 'invalid_grant', error_description: description }, 'application/json', CORS);
  if (p.grant_type === 'authorization_code') {
    const code = openToken(SECRET, p.code || '');
    if (!code || code.t !== 'co' || code.e < now()) return deny('El código no es válido o ya venció.');
    if (code.ci !== sha(p.client_id || '')) return deny('El código pertenece a otra aplicación.');
    if (p.redirect_uri && p.redirect_uri !== code.ru) return deny('redirect_uri no coincide.');
    if (!p.code_verifier || sha(p.code_verifier) !== code.ch) return deny('La verificación PKCE no coincide.');
    const mark = sha(p.code);
    for (const [k, exp] of usedCodes) if (exp < now()) usedCodes.delete(k);
    if (usedCodes.has(mark)) return deny('El código ya fue usado.');
    usedCodes.set(mark, code.e);
    return send(res, 200, issueTokens(code.d, code.ci), 'application/json', CORS);
  }
  if (p.grant_type === 'refresh_token') {
    const rt = openToken(SECRET, p.refresh_token || '');
    if (!rt || rt.t !== 'rt') return deny('El refresh token no es válido.');
    if (p.client_id && rt.ci !== sha(p.client_id)) return deny('El refresh token pertenece a otra aplicación.');
    return send(res, 200, issueTokens(rt.d, rt.ci), 'application/json', CORS);
  }
  send(res, 400, { error: 'unsupported_grant_type' }, 'application/json', CORS);
}

// Endpoint MCP único: exige la credencial que entregó /token.
async function handleMcpBearer(req, res, pathname) {
  const m = String(req.headers.authorization || '').match(/^Bearer\s+([A-Za-z0-9_-]+)\s*$/i);
  const token = m ? openToken(SECRET, m[1]) : null;
  if (!token || token.t !== 'at' || token.e < now()) {
    const challenge = `Bearer resource_metadata="${baseUrl(req)}/.well-known/oauth-protected-resource${pathname.replace(/\/+$/, '')}"${m ? ', error="invalid_token"' : ''}`;
    return send(res, 401, { error: 'Inicia sesión para usar este conector.' }, 'application/json', { ...CORS, 'WWW-Authenticate': challenge });
  }
  return runMcp(req, res, token.d);
}

async function handleMcp(req, res, token) {
  const data = openToken(SECRET, token);
  // Los tokens de OAuth llevan tipo (t) y no sirven como URL personal.
  if (!data || data.t) return send(res, 401, { error: 'URL de conexión no válida. Genera una nueva.' });
  return runMcp(req, res, data);
}

async function runMcp(req, res, data) {
  for (const [k, v] of Object.entries(CORS)) res.setHeader(k, v);
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return send(res, 405, { jsonrpc: '2.0', error: { code: -32000, message: 'Método no permitido.' }, id: null });
  }
  let body;
  try {
    body = JSON.parse(await readBody(req));
  } catch {
    return send(res, 400, { jsonrpc: '2.0', error: { code: -32700, message: 'JSON no válido.' }, id: null });
  }
  // Una credencial puede llevar un buzón o varios.
  const configs = (Array.isArray(data) ? data : [data]).map(configFromToken);
  for (const c of configs) await assertPublicHost(c.imap.host);
  // Sin estado: cada petición crea su servidor y no queda nada en memoria.
  const server = buildServer(configs.length > 1 ? configs : configs[0]);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    // Respuesta JSON simple: funciona mejor detrás de Apache/Passenger que el streaming.
    enableJsonResponse: true,
  });
  res.on('close', () => {
    transport.close().catch(() => {});
    server.close().catch(() => {});
  });
  await server.connect(transport);
  await transport.handleRequest(req, res, body);
}

const httpServer = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    let { pathname } = url;
    // Passenger entrega la ruta completa; otros proxys la recortan: se aceptan ambas.
    if (BASE_PATH && (pathname === BASE_PATH || pathname.startsWith(`${BASE_PATH}/`))) {
      pathname = pathname.slice(BASE_PATH.length) || '/';
    }
    const mcp = pathname.match(/^\/c\/([A-Za-z0-9_-]+)\/mcp\/?$/);
    if (mcp) return await handleMcp(req, res, mcp[1]);
    if (req.method === 'OPTIONS') return send(res, 204, '', 'text/plain', CORS);
    if (MCP_PATH.test(pathname)) return await handleMcpBearer(req, res, pathname);
    if (pathname.startsWith('/.well-known/oauth-protected-resource')) return send(res, 200, resourceMetadata(baseUrl(req), pathname), 'application/json', CORS);
    if (pathname.startsWith('/.well-known/oauth-authorization-server') || pathname.startsWith('/.well-known/openid-configuration')) {
      return send(res, 200, oauthMetadata(baseUrl(req)), 'application/json', CORS);
    }
    if (pathname === '/register' && req.method === 'POST') return await handleRegister(req, res);
    if (pathname === '/authorize' && (req.method === 'GET' || req.method === 'POST')) return await handleAuthorize(req, res, url);
    if (pathname === '/token' && req.method === 'POST') return await handleToken(req, res);
    if (pathname === '/' && req.method === 'GET') return send(res, 200, renderPage(`${baseUrl(req)}/mcp`), 'text/html');
    if (pathname === '/crear' && req.method === 'POST') return await handleCreate(req, res);
    if (pathname === '/health') return send(res, 200, { ok: true });
    send(res, 404, { error: 'No encontrado.' });
  } catch (err) {
    // Nunca se registran URLs ni cuerpos: contienen credenciales.
    console.error('Error interno:', err?.message);
    if (!res.headersSent) send(res, 500, { error: 'Error interno.' });
    else res.end();
  }
});

httpServer.listen(PORT, () => {
  console.error(`webmail-mcp (modo alojado) escuchando en el puerto ${PORT}`);
});
