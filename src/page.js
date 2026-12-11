// Páginas del modo alojado: la portada (dirección del conector y pasos) y la
// pantalla de inicio de sesión que abre la app de IA al conectar.
const BRAND = process.env.BRAND_NAME || 'Level Up Peru';

// Personalización opcional para integrar la página en la web de quien la aloja.
const esc = (s) => String(s).replace(/[&<>"'`$\\]/g, (c) => `&#${c.charCodeAt(0)};`);
const httpUrl = (v) => (/^https?:\/\/[^\s"'<>]+$/.test(v || '') ? v : '');
const DARK = process.env.THEME === 'dark';
const ACCENT = /^#[0-9a-fA-F]{6}$/.test(process.env.ACCENT_COLOR || '') ? process.env.ACCENT_COLOR : '';
const NAV_SCRIPT = httpUrl(process.env.NAV_SCRIPT_URL); // script que dibuja el menú y el pie del sitio
const HUB_URL = httpUrl(process.env.HUB_URL); // página con el resto de conectores
const FONT_CSS = httpUrl(process.env.FONT_CSS_URL); // p. ej. una hoja de Google Fonts
const FONT_FAMILY = FONT_CSS
  ? decodeURIComponent((FONT_CSS.match(/family=([^:&]+)/) || [])[1] || '').replace(/\+/g, ' ').replace(/[^\w ]/g, '')
  : '';

// Por defecto la página no se indexa; con INDEXABLE=true los buscadores pueden mostrarla.
const INDEXABLE = process.env.INDEXABLE === 'true';
const CANONICAL = httpUrl((process.env.PUBLIC_URL || '').replace(/\/+$/, '')) ? `${process.env.PUBLIC_URL.replace(/\/+$/, '')}/` : '';
const DESCRIPTION =
  'Conector MCP gratuito para el correo de tu hosting (cPanel, Plesk, DirectAdmin): pega una sola dirección en Claude e inicia sesión desde ahí. Código abierto, sin instalar nada.';
const REPO_URL = 'https://github.com/leveluperu-dev/webmail-mcp';

// Texto negro o blanco sobre el color de acento, según su luminosidad.
function onAccent(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#000' : '#fff';
}

function themeCss(withNav = true) {
  let css = '';
  if (DARK) {
    css +=
      ':root{--bg:#080808;--card:#111;--text:#e8e8e8;--muted:#888;--line:rgba(255,255,255,.12);--ok:#5fd39a;--err:#ff8a80;--accent:#6ea8ff;--field:#0b0b0b}' +
      'form,.result{border-radius:20px;box-shadow:8px 8px 24px rgba(0,0,0,.6),-4px -4px 14px rgba(255,255,255,.03),inset 0 1px 0 rgba(255,255,255,.04)}' +
      'h1{font-size:clamp(1.9rem,4.5vw,2.6rem);font-weight:900;color:#fff;line-height:1.1;letter-spacing:-.03em;margin-bottom:.6rem}' +
      'button{border-radius:50px;font-weight:700}input:focus,textarea:focus{outline:none;border-color:var(--accent)}';
  }
  if (ACCENT) css += `:root{--accent:${ACCENT};--on-accent:${onAccent(ACCENT)}}`;
  if (FONT_FAMILY) css += `body,input,button{font-family:"${FONT_FAMILY}",system-ui,sans-serif}`;
  if (NAV_SCRIPT && withNav) css += 'body{padding-top:92px}';
  return css;
}

const CSS = `
  :root { --on-accent:#fff; --field:var(--bg); --bg:#f6f7f9; --card:#fff; --text:#16181d; --muted:#5b6270; --line:#d9dde3; --accent:#1f6feb; --ok:#11734b; --err:#b3261e; }
  @media (prefers-color-scheme: dark) {
    :root { --bg:#111317; --card:#1a1d23; --text:#eceef2; --muted:#9aa3b2; --line:#2e333c; --accent:#6ea8ff; --ok:#5fd39a; --err:#ff8a80; }
  }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--text); font:16px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width:1040px; margin:0 auto; padding:32px 16px 48px; }
  h1 { font-size:1.7rem; margin:0 0 6px; line-height:1.15; }
  .lead { font-size:1.02rem; max-width:62ch; margin-bottom:24px; }
  .lead b, .steps b, .trust b { color:var(--text); }
  .cols { display:grid; gap:24px; }
  @media (min-width:900px) { .cols { grid-template-columns:1fr 440px; gap:36px; align-items:start; } .formcol { position:sticky; top:110px; } }
  .steps { list-style:none; padding:0; margin:0 0 20px; display:grid; gap:10px; counter-reset:s; }
  .steps li { counter-increment:s; display:grid; grid-template-columns:34px 1fr; gap:12px; align-items:start; color:var(--muted); font-size:.93rem; }
  .steps li::before { content:counter(s); width:34px; height:34px; border-radius:50%; display:grid; place-items:center; background:var(--accent); color:var(--on-accent); font-weight:800; }
  .steps li b { display:block; font-size:1rem; }
  .path { display:inline-block; margin-top:4px; padding:2px 8px; border:1px solid var(--line); border-radius:6px; color:var(--text); font-size:.85rem; }
  .trust { border:1px solid var(--line); border-radius:12px; padding:18px 20px; background:var(--card); }
  .trust h2 { font-size:1.05rem; margin:0 0 10px; color:var(--text); }
  .trust ul { list-style:none; padding:0; margin:0; display:grid; gap:10px; }
  .trust li { padding-left:26px; position:relative; color:var(--muted); font-size:.92rem; }
  .trust li::before { content:'✓'; position:absolute; left:0; top:0; color:var(--ok); font-weight:800; }
  .trust .fine { margin:12px 0 0; font-size:.82rem; }
  .trust a, .note a { color:var(--accent); }
  .pw { position:relative; } .pw input { padding-right:84px; }
  button.ghost { width:auto; margin:0; padding:6px 12px; background:transparent; color:var(--accent); border:1px solid var(--line); border-radius:8px; font-size:.85rem; }
  .pw .ghost { position:absolute; right:6px; top:50%; transform:translateY(-50%); border:0; }
  button.wide { width:100%; margin-top:14px; padding:10px; }
  details#adv { margin-top:14px; border-top:1px solid var(--line); padding-top:12px; }
  details#adv summary { cursor:pointer; color:var(--muted); font-size:.88rem; font-weight:600; }
  details#adv[open] summary { margin-bottom:6px; }
  .mini { font-size:.88rem; margin:0 0 10px; } .mini b { color:var(--text); }
  .next li { margin-bottom:6px; } .next a { color:var(--accent); font-weight:600; } .next b { color:var(--text); }
  .error:empty { display:none; }
  .error { border:1px solid var(--err); border-radius:8px; padding:10px 12px; font-size:.9rem; }
  /* En celular: pasos, luego el formulario, y debajo el detalle de garantías */
  @media (max-width:899px) { .info { display:contents; } .steps { order:1; margin-bottom:0; } .formcol { order:2; } .trust { order:3; } }
  form { scroll-margin-top:110px; }
  p { color:var(--muted); margin:0 0 16px; }
  form, .result { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:20px; }
  label { display:block; font-weight:600; font-size:.9rem; margin:14px 0 4px; }
  label:first-child { margin-top:0; }
  input[type=email], input[type=password], input[type=text] { width:100%; padding:10px 12px; border:1px solid var(--line); border-radius:8px; background:var(--field); color:var(--text); font:inherit; }
  .check { display:flex; gap:8px; align-items:center; margin-top:14px; font-weight:400; }
  small { color:var(--muted); display:block; margin-top:4px; }
  button { margin-top:18px; width:100%; padding:12px; border:0; border-radius:8px; background:var(--accent); color:var(--on-accent); font:inherit; font-weight:600; cursor:pointer; }
  button:disabled { opacity:.6; cursor:wait; }
  .error { color:var(--err); margin-top:12px; }
  .result { margin-top:16px; display:none; }
  .result h2 { font-size:1.1rem; margin:0 0 8px; color:var(--ok); }
  textarea { width:100%; height:110px; padding:10px; border:1px solid var(--line); border-radius:8px; background:var(--bg); color:var(--text); font:13px/1.4 ui-monospace, Consolas, monospace; word-break:break-all; resize:none; }
  ol { padding-left:20px; margin:12px 0 0; color:var(--muted); }
  .note { font-size:.85rem; margin-top:20px; }
  .hub { display:inline-flex; align-items:center; gap:.4rem; margin-bottom:18px; padding:.3rem .9rem; border:1px solid var(--line); border-radius:50px; color:var(--accent); font-size:.75rem; font-weight:700; letter-spacing:.08em; text-transform:uppercase; text-decoration:none; }
  .hub:hover { border-color:var(--accent); }
  .url { display:flex; gap:8px; align-items:stretch; }
  .url input { flex:1; min-width:0; padding:12px; border:1px solid var(--line); border-radius:8px; background:var(--field); color:var(--text); font:14px/1.3 ui-monospace, Consolas, monospace; }
  .url button { width:auto; margin:0; padding:0 18px; white-space:nowrap; }
  .card label { margin-top:12px; } .card .next { margin-top:16px; }
  /* En celular la dirección va entera en su línea: el final (/2, /3) es lo que distingue cada una */
  @media (max-width:560px) { .url { flex-wrap:wrap; } .url input { flex:1 1 100%; font-size:12px; padding:10px 8px; } .url button { width:100%; padding:9px; } }
  .card { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:20px; }
  .card h2 { font-size:1.05rem; margin:0 0 10px; color:var(--text); }
  .login { max-width:440px; margin:0 auto; padding:28px 16px 40px; }
  .login h1 { font-size:1.45rem; margin:0 0 8px; }
  .brand { font-weight:800; letter-spacing:.04em; font-size:.8rem; text-transform:uppercase; color:var(--muted); margin:0 0 18px; }
  .who { border:1px solid var(--line); border-radius:10px; padding:10px 12px; font-size:.9rem; margin-bottom:16px; }
  .who b { color:var(--text); }
  .facts { list-style:none; padding:0; margin:18px 0 0; display:grid; gap:8px; }
  .facts li { padding-left:24px; position:relative; color:var(--muted); font-size:.85rem; }
  .facts li::before { content:'✓'; position:absolute; left:0; color:var(--ok); font-weight:800; }
  .facts a { color:var(--accent); }
  .added { border:1px solid var(--ok); border-radius:10px; padding:10px 12px; margin-bottom:12px; font-size:.9rem; }
  .added b { color:var(--ok); } .added ul { list-style:none; margin:6px 0 0; padding:0; color:var(--text); }
  .added li::before { content:'✓ '; color:var(--ok); font-weight:800; } .added span { color:var(--muted); font-size:.8rem; }
  .okmsg { color:var(--ok); font-size:.9rem; margin:0 0 12px; }
  #f .error { margin-top:14px; } #f .error + button { margin-top:14px; }
`;

function shell({ title, body, script = '', nav = true, index = false, description = DESCRIPTION }) {
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${index && INDEXABLE ? `<meta name="robots" content="index,follow">${CANONICAL ? `\n<link rel="canonical" href="${esc(CANONICAL)}">\n<meta property="og:url" content="${esc(CANONICAL)}">` : ''}` : '<meta name="robots" content="noindex">'}
<meta name="description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<title>${esc(title)}</title>${FONT_CSS ? `\n<link rel="stylesheet" href="${esc(FONT_CSS)}">` : ''}
<style>
${CSS}  ${themeCss(nav)}
</style>${NAV_SCRIPT && nav ? `\n<script src="${esc(NAV_SCRIPT)}" defer></script>` : ''}
</head>
<body>
${body}${script ? `\n<script>${script}</script>` : ''}
</body>
</html>`;
}

// Portada: la dirección única del conector y cómo añadirla. Aquí no se pide ninguna contraseña.
export function renderPage(mcpUrl) {
  const body = `<main>${HUB_URL ? `\n  <a class="hub" href="${esc(HUB_URL)}">← Explorar más conectores</a>` : ''}
  <h1>Conecta tu correo a Claude</h1>
  <p class="lead">Copia esta dirección y añádela en Claude como <b>conector personalizado</b>. Claude te pedirá iniciar sesión en tu correo ahí mismo, y desde entonces podrá leerlo y redactar y enviar mensajes desde tu cuenta. Gratis, para el correo de tu dominio (cPanel, Plesk, DirectAdmin).</p>

  <div class="cols">
  <section class="info">
    <ol class="steps">
      <li><span><b>Copia la dirección del conector</b>Es la misma para todos y no contiene nada tuyo.</span></li>
      <li><span><b>Añádela en Claude</b>No se pega en el chat: va en los ajustes.<br><span class="path">Configuración → Conectores → Añadir conector personalizado</span></span></li>
      <li><span><b>Inicia sesión desde Claude</b>Al conectar, Claude abre la ventana de inicio de sesión de tu correo. Ahí agregas uno o varios correos y eliges, para cada uno, acceso completo o solo lectura.</span></li>
      <li><span><b>Pídele lo que necesites</b>«¿Qué correos sin leer tengo?» · «Arma la propuesta para Ana y envíasela desde ventas@» · «Déjame un borrador de respuesta».</span></li>
    </ol>
  </section>

  <section class="formcol">
    <div class="card">
      <h2>Dirección del conector</h2>
      <div class="url"><input id="u0" class="u" readonly value="${esc(mcpUrl)}" aria-label="Dirección del conector"><button class="c" type="button" data-for="u0">Copiar</button></div>
      <small>Sirve para uno o varios correos: al iniciar sesión puedes agregar todos los que quieras.</small>
      <ol class="next">
        <li>Abre <a href="https://claude.ai/settings/connectors" target="_blank" rel="noopener">Configuración → Conectores</a> en Claude.</li>
        <li>Elige <b>Añadir conector personalizado</b>, pega la dirección y ponle un nombre (por ejemplo «Mi correo»).</li>
        <li>Pulsa <b>Conectar</b> e inicia sesión con tu correo. ¿Tienes más? Pulsa <b>Conectar y agregar otro correo</b>.</li>
      </ol>
      <details id="adv">
        <summary>¿Prefieres un conector separado por cada correo?</summary>
        <p class="mini" style="margin-top:8px">También se puede. Claude no acepta la misma dirección dos veces, así que agrégale un número o un nombre al final:</p>
        <p class="mini"><b>${esc(mcpUrl)}/2</b><br><b>${esc(mcpUrl)}/ventas</b></p>
      </details>
    </div>
    <div class="trust" style="margin-top:16px">
      <h2>Sobre tu contraseña</h2>
      <ul>
        <li><b>Esta página no la pide.</b> Solo se escribe en la ventana de inicio de sesión que abre tu aplicación de IA al conectar.</li>
        <li><b>Por qué hace falta.</b> El correo de hosting se abre igual que en Outlook o en el celular: con el correo y su contraseña. No ofrece otra forma de acceso.</li>
        <li><b>No hay base de datos.</b> No guardamos tu contraseña ni tus correos: la contraseña viaja cifrada (AES-256) dentro de la credencial que conserva tu aplicación de IA.</li>
        <li><b>Tú decides.</b> Puedes dar acceso de <b>solo lectura</b> y anularlo cuando quieras: desconecta el conector o cambia la contraseña del correo.</li>
        <li><b>Puedes comprobarlo.</b> El código es abierto y gratuito: <a href="${REPO_URL}" target="_blank" rel="noopener">revísalo en GitHub</a> o instálalo en tu propio hosting.</li>
      </ul>
      <p class="fine">Lo que sí pasa por nuestro servidor: tus correos, solo mientras la IA los consulta. Servicio operado por ${esc(BRAND)}.</p>
    </div>
  </section>
  </div>
</main>`;
  const script = `
  document.querySelectorAll('.u').forEach((u) => u.addEventListener('focus', () => u.select()));
  document.querySelectorAll('.c').forEach((c) => c.addEventListener('click', async () => {
    const u = document.getElementById(c.dataset.for);
    try { await navigator.clipboard.writeText(u.value); } catch (err) { u.select(); document.execCommand('copy'); }
    document.querySelectorAll('.c').forEach((x) => { x.textContent = 'Copiar'; });
    c.textContent = '✓ Copiada';
  }));`;
  return shell({ title: `Conecta tu correo a Claude (cPanel, Plesk, DirectAdmin) | ${BRAND}`, body, script, index: true });
}

// Pantalla de inicio de sesión (paso de autorización OAuth). La abre la app de IA.
export function renderLogin({ action, clientName, returnTo, hidden = {}, values = {}, error = '', focus = 'email', added = [], notice = '' }) {
  const n = added.length;
  const addedBox = n
    ? `<div class="added"><b>${n === 1 ? 'Correo agregado' : `${n} correos agregados`}</b><ul>${added.map((a) => `<li>${esc(a.email)}${a.readOnly ? ' <span>solo lectura</span>' : ''}</li>`).join('')}</ul></div>`
    : '';
  const fields = Object.entries(hidden).map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`).join('');
  const body = `<main class="login">
  <p class="brand">${esc(BRAND)}</p>
  <h1>${n ? 'Agrega otro correo' : 'Inicia sesión en tu correo'}</h1>
  <p class="who"><b>${esc(clientName)}</b> quiere conectarse a tu correo. Al terminar volverás a <b>${esc(returnTo)}</b>.</p>
  ${addedBox}${notice ? `<p class="okmsg" role="status">✓ ${esc(notice)}</p>` : ''}
  <form id="f" method="post" action="${esc(action)}" novalidate>
    ${fields}<input type="hidden" name="step" id="step" value="finish">
    <label for="email">Tu correo</label>
    <input id="email" name="email" type="email" required autocomplete="username" inputmode="email" placeholder="tu@tuempresa.com" value="${esc(values.email || '')}">

    <label for="password">Contraseña del correo</label>
    <div class="pw"><input id="password" name="password" type="password" required autocomplete="current-password"><button type="button" id="see" class="ghost" aria-label="Mostrar contraseña">Ver</button></div>
    <small>La misma con la que entras a tu webmail.</small>

    <label class="check"><input id="readOnly" name="readOnly" type="checkbox" value="1"${values.readOnly ? ' checked' : ''}> Solo lectura (la IA no podrá enviar, mover ni borrar)</label>

    <details id="adv"${values.host || focus === 'host' ? ' open' : ''}>
      <summary>Opciones avanzadas</summary>
      <label for="name">Tu nombre al enviar (opcional)</label>
      <input id="name" name="name" type="text" autocomplete="name" placeholder="Ana Pérez" value="${esc(values.name || '')}">
      <label for="host">Servidor de correo (opcional)</label>
      <input id="host" name="host" type="text" autocapitalize="none" spellcheck="false" placeholder="mail.tuempresa.com" value="${esc(values.host || '')}">
      <small>Solo si tu hosting usa otro nombre. Vacío = mail. seguido de tu dominio.</small>
    </details>

    <div class="error" id="e" role="alert">${esc(error)}</div>
    <button id="b" type="submit" data-step="finish">${n ? 'Agregar y terminar' : 'Conectar mi correo'}</button>
    <button type="submit" class="ghost wide" data-step="more">${n ? 'Agregar este y sumar otro' : 'Conectar y agregar otro correo'}</button>${n ? `
    <button type="submit" class="ghost wide" data-step="done">Terminar solo con ${n === 1 ? 'el correo agregado' : `los ${n} agregados`}</button>` : ''}
  </form>
  <ul class="facts">
    <li>Tu contraseña no se guarda en ninguna base de datos: viaja cifrada dentro de la credencial que conserva ${esc(clientName)}.</li>
    <li>Puedes conectar varios correos en este mismo conector; luego le dices a la IA desde cuál leer o enviar.</li>
    <li>Para quitar el acceso, desconecta el conector o cambia la contraseña del correo.</li>
    <li>Código abierto y gratuito: <a href="${REPO_URL}" target="_blank" rel="noopener">revísalo en GitHub</a>.</li>
  </ul>
</main>`;
  const script = `
  const $ = (id) => document.getElementById(id);
  $('see').addEventListener('click', () => {
    const show = $('password').type === 'password';
    $('password').type = show ? 'text' : 'password';
    $('see').textContent = show ? 'Ocultar' : 'Ver';
  });
  const fail = (msg, field) => { $('e').textContent = msg; $(field).focus(); };
  const buttons = [...document.querySelectorAll('#f button[type=submit]')];
  const labels = buttons.map((b) => b.textContent);
  $('f').addEventListener('submit', (ev) => {
    const step = (ev.submitter && ev.submitter.dataset.step) || 'finish';
    $('step').value = step;
    if (step !== 'done') {
      if (!/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test($('email').value.trim())) { ev.preventDefault(); return fail('Escribe tu correo completo, por ejemplo tu@tuempresa.com.', 'email'); }
      if (!$('password').value) { ev.preventDefault(); return fail('Escribe la contraseña de tu correo.', 'password'); }
    }
    // Se desactivan después de armar el envío, para evitar el doble clic.
    setTimeout(() => buttons.forEach((b) => { b.disabled = true; }), 0);
    if (ev.submitter) ev.submitter.textContent = step === 'done' ? 'Volviendo…' : 'Comprobando tu buzón…';
  });
  window.addEventListener('pageshow', () => buttons.forEach((b, i) => { b.disabled = false; b.textContent = labels[i]; }));
  ${JSON.stringify(focus)} && $(${JSON.stringify(focus)}) && $(${JSON.stringify(focus)}).focus();`;
  return shell({ title: `Inicia sesión en tu correo | ${BRAND}`, body, script, nav: false });
}

// Aviso cuando la petición de conexión llega mal formada.
export function renderNotice(title, message) {
  return shell({ title: `${title} | ${BRAND}`, nav: false, body: `<main class="login"><p class="brand">${esc(BRAND)}</p><h1>${esc(title)}</h1><p>${esc(message)}</p></main>` });
}
