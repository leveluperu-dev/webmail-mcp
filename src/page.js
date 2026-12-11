// Página para que cualquier persona cree su URL personal de conexión.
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
  'Conecta gratis el correo de tu hosting (cPanel, Plesk, DirectAdmin) con Claude: crea tu enlace personal y pégalo como conector. Código abierto, sin instalar nada.';
const REPO_URL = 'https://github.com/leveluperu-dev/webmail-mcp';

// Texto negro o blanco sobre el color de acento, según su luminosidad.
function onAccent(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#000' : '#fff';
}

function themeCss() {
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
  if (NAV_SCRIPT) css += 'body{padding-top:92px}';
  return css;
}

export function renderPage(basePath = '') {
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${INDEXABLE ? `<meta name="robots" content="index,follow">${CANONICAL ? `\n<link rel="canonical" href="${esc(CANONICAL)}">\n<meta property="og:url" content="${esc(CANONICAL)}">` : ''}` : '<meta name="robots" content="noindex">'}
<meta name="description" content="${esc(DESCRIPTION)}">
<meta property="og:type" content="website">
<meta property="og:title" content="Conecta tu correo a Claude | ${esc(BRAND)}">
<meta property="og:description" content="${esc(DESCRIPTION)}">
<title>Conecta tu correo a Claude (cPanel, Plesk, DirectAdmin) | ${esc(BRAND)}</title>${FONT_CSS ? `\n<link rel="stylesheet" href="${esc(FONT_CSS)}">` : ''}
<style>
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
  ${themeCss()}
</style>${NAV_SCRIPT ? `\n<script src="${esc(NAV_SCRIPT)}" defer></script>` : ''}
</head>
<body>
<main>${HUB_URL ? `\n  <a class="hub" href="${esc(HUB_URL)}">← Explorar más conectores</a>` : ''}
  <h1>Añade tu correo a Claude como conector</h1>
  <p class="lead">Crea tu enlace personal y añádelo en Claude como <b>conector personalizado</b>. Claude podrá leer tu correo y redactar y enviar mensajes desde tu cuenta. Gratis, para el correo de tu dominio (cPanel, Plesk, DirectAdmin).</p>

  <div class="cols">
  <section class="info">
    <ol class="steps">
      <li><span><b>Crea tu enlace en esta página</b>Escribe tu correo y su contraseña. Comprobamos que el buzón responda y te damos un enlace único.</span></li>
      <li><span><b>Añádelo en Claude</b>No se pega en el chat: va en los ajustes.<br><span class="path">Configuración → Conectores → Añadir conector personalizado</span></span></li>
      <li><span><b>Pídele lo que necesites</b>«¿Qué correos sin leer tengo?» · «Arma la propuesta para Ana y envíasela» · «Déjame un borrador de respuesta».</span></li>
    </ol>

    <div class="trust">
      <h2>Antes de escribir tu contraseña</h2>
      <ul>
        <li><b>Por qué la pedimos.</b> Claude entra a tu buzón igual que Outlook o el correo de tu celular: con tu correo y tu contraseña. El correo de hosting no ofrece otra forma de acceso.</li>
        <li><b>No hay base de datos.</b> No guardamos tu contraseña ni tus correos: la contraseña queda cifrada (AES-256) dentro de tu enlace y solo se usa mientras Claude consulta el buzón.</li>
        <li><b>Tú decides el alcance.</b> Puedes crear el enlace en <b>solo lectura</b>, y anularlo cuando quieras cambiando la contraseña de tu correo.</li>
        <li><b>Puedes comprobarlo.</b> El código es abierto y gratuito: <a href="${REPO_URL}" target="_blank" rel="noopener">revísalo en GitHub</a>. Si prefieres que nada pase por nuestro servidor, instálalo en tu propio equipo.</li>
      </ul>
      <p class="fine">Lo que sí pasa por nuestro servidor: tus correos, solo mientras Claude los consulta. Servicio operado por ${esc(BRAND)}.</p>
    </div>
  </section>

  <section class="formcol">
  <form id="f" novalidate>
    <label for="email">Tu correo</label>
    <input id="email" type="email" required autocomplete="username" inputmode="email" placeholder="tu@tuempresa.com">

    <label for="password">Contraseña del correo</label>
    <div class="pw"><input id="password" type="password" required autocomplete="current-password"><button type="button" id="see" class="ghost" aria-label="Mostrar contraseña">Ver</button></div>
    <small>La misma con la que entras a tu webmail. No se guarda: queda cifrada dentro de tu enlace.</small>

    <label class="check"><input id="readOnly" type="checkbox"> Solo lectura (Claude no podrá enviar, mover ni borrar)</label>

    <details id="adv">
      <summary>Opciones avanzadas</summary>
      <label for="name">Tu nombre al enviar (opcional)</label>
      <input id="name" type="text" autocomplete="name" placeholder="Ana Pérez">
      <label for="host">Servidor de correo (opcional)</label>
      <input id="host" type="text" autocapitalize="none" spellcheck="false" placeholder="mail.tuempresa.com">
      <small>Solo si tu hosting usa otro nombre. Vacío = mail. seguido de tu dominio.</small>
    </details>

    <button id="b" type="submit">Crear mi enlace</button>
    <div class="error" id="e" role="alert"></div>
  </form>

  <div class="result" id="r" tabindex="-1">
    <h2>✓ Tu enlace está listo</h2>
    <p class="mini">Buzón comprobado: <b id="who"></b></p>
    <textarea id="u" readonly aria-label="Enlace de conexión"></textarea>
    <button id="c" type="button">Copiar enlace</button>
    <ol class="next">
      <li>Abre <a href="https://claude.ai/settings/connectors" target="_blank" rel="noopener">Configuración → Conectores</a> en Claude.</li>
      <li>Elige <b>Añadir conector personalizado</b>.</li>
      <li>Ponle un nombre (por ejemplo «Mi correo»), pega el enlace y guarda.</li>
      <li>En un chat nuevo, pídele algo: «¿Qué correos sin leer tengo?»</li>
    </ol>
    <button id="again" type="button" class="ghost wide">Crear otro enlace</button>
  </div>

  <p class="note">Este enlace es como una llave de tu buzón: no lo compartas ni lo pegues en un chat. Para anularlo, cambia la contraseña de tu correo.</p>
  </section>
  </div>
</main>
<script>
  const $ = (id) => document.getElementById(id);
  const fail = (msg, field) => { $('e').textContent = msg; if (field) $(field).focus(); };
  $('see').addEventListener('click', () => {
    const show = $('password').type === 'password';
    $('password').type = show ? 'text' : 'password';
    $('see').textContent = show ? 'Ocultar' : 'Ver';
  });
  $('f').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    $('e').textContent = '';
    const email = $('email').value.trim();
    if (!/^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$/.test(email)) return fail('Escribe tu correo completo, por ejemplo tu@tuempresa.com.', 'email');
    if (!$('password').value) return fail('Escribe la contraseña de tu correo.', 'password');
    $('b').disabled = true;
    $('b').textContent = 'Comprobando tu buzón…';
    try {
      const res = await fetch('${basePath}/crear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email, password: $('password').value, name: $('name').value,
          host: $('host').value, readOnly: $('readOnly').checked,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.code === 'host') $('adv').open = true;
        return fail(data.error || 'No se pudo crear el enlace. Inténtalo otra vez.', data.code === 'host' ? 'host' : data.code === 'auth' ? 'password' : 'email');
      }
      $('u').value = data.url;
      $('who').textContent = email + ($('readOnly').checked ? ' · solo lectura' : '');
      $('password').value = '';
      $('f').style.display = 'none';
      $('r').style.display = 'block';
      $('c').textContent = 'Copiar enlace';
      $('r').scrollIntoView({ behavior: 'smooth', block: 'start' });
      $('r').focus({ preventScroll: true });
    } catch (err) {
      fail('No hay conexión con el servicio. Revisa tu internet e inténtalo otra vez.');
    } finally {
      $('b').disabled = false;
      $('b').textContent = 'Crear mi enlace';
    }
  });
  $('c').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('u').value);
    } catch (err) {
      $('u').select();
      document.execCommand('copy');
    }
    $('c').textContent = '✓ Copiado. Ahora pégalo en Claude';
  });
  $('u').addEventListener('focus', () => $('u').select());
  $('again').addEventListener('click', () => {
    $('r').style.display = 'none';
    $('u').value = '';
    $('f').style.display = '';
    $('email').focus();
  });
</script>
</body>
</html>`;
}
