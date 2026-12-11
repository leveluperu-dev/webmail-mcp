// Modo alojado: un servidor HTTP que da a cada usuario una URL personal para
// añadir como conector en Claude, sin instalar nada.
//
//   GET  /                 página para crear la URL personal
//   POST /crear            valida el buzón y devuelve la URL
//   POST /c/<token>/mcp    endpoint MCP (Streamable HTTP, sin estado)
//
// Debe publicarse siempre detrás de HTTPS.
import http from 'node:http';
import dns from 'node:dns/promises';
import net from 'node:net';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { loadConfig } from './config.js';
import { buildServer } from './server.js';
import { listFolders } from './mail.js';
import { sealToken, openToken } from './token.js';
import { renderPage } from './page.js';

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
  return recent.length > 10;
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

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, {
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
  const email = String(input.email || '').trim();
  const password = String(input.password || '');
  const host = String(input.host || '').trim();
  if (!email.includes('@') || !password) {
    return send(res, 400, { error: 'Indica tu correo y tu contraseña.' });
  }
  const domain = email.split('@').pop().toLowerCase();
  if (!host && WEBMAIL_PROVIDERS.test(domain)) {
    return send(res, 400, {
      code: 'unsupported',
      error: `Este conector todavía no funciona con cuentas de ${domain}. Sirve para el correo de tu propio dominio (el de tu hosting), por ejemplo tu@tuempresa.com.`,
    });
  }
  const data = { u: email, p: password, h: host, n: String(input.name || '').trim(), r: input.readOnly ? 1 : 0 };
  const config = configFromToken(data);
  try {
    await assertPublicHost(config.imap.host);
    // Solo se entrega la URL si el buzón acepta esas credenciales.
    await listFolders(config);
  } catch (err) {
    return send(res, 400, explainFailure(err, config.imap.host));
  }
  send(res, 200, { url: `${baseUrl(req)}/c/${sealToken(SECRET, data)}/mcp`, host: config.imap.host });
}

async function handleMcp(req, res, token) {
  const data = openToken(SECRET, token);
  if (!data) return send(res, 401, { error: 'URL de conexión no válida. Genera una nueva.' });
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
  const config = configFromToken(data);
  await assertPublicHost(config.imap.host);
  // Sin estado: cada petición crea su servidor y no queda nada en memoria.
  const server = buildServer(config);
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
    let { pathname } = new URL(req.url, 'http://localhost');
    // Passenger entrega la ruta completa; otros proxys la recortan: se aceptan ambas.
    if (BASE_PATH && (pathname === BASE_PATH || pathname.startsWith(`${BASE_PATH}/`))) {
      pathname = pathname.slice(BASE_PATH.length) || '/';
    }
    const mcp = pathname.match(/^\/c\/([A-Za-z0-9_-]+)\/mcp\/?$/);
    if (mcp) return await handleMcp(req, res, mcp[1]);
    if (pathname === '/' && req.method === 'GET') return send(res, 200, renderPage(BASE_PATH), 'text/html');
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
