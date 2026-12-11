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
  main { max-width:520px; margin:0 auto; padding:32px 16px 48px; }
  h1 { font-size:1.5rem; margin:0 0 4px; }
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
  <h1>Conecta tu correo a Claude</h1>
  <p>Funciona con el correo de cualquier hosting (cPanel, Plesk, DirectAdmin). Un servicio de ${BRAND}.</p>

  <form id="f">
    <label for="email">Tu correo</label>
    <input id="email" type="email" required autocomplete="username" placeholder="tu@tudominio.com">

    <label for="password">Contraseña del correo</label>
    <input id="password" type="password" required autocomplete="current-password">

    <label for="host">Servidor de correo (opcional)</label>
    <input id="host" type="text" placeholder="mail.tudominio.com">
    <small>Si lo dejas vacío se usa mail. seguido de tu dominio.</small>

    <label class="check"><input id="readOnly" type="checkbox"> Solo lectura (Claude no podrá enviar, mover ni borrar)</label>

    <button id="b" type="submit">Crear mi URL de conexión</button>
    <div class="error" id="e" role="alert"></div>
  </form>

  <div class="result" id="r">
    <h2>Tu URL está lista</h2>
    <textarea id="u" readonly aria-label="URL de conexión"></textarea>
    <button id="c" type="button">Copiar URL</button>
    <ol>
      <li>En Claude abre <b>Configuración → Conectores</b>.</li>
      <li>Elige <b>Añadir conector personalizado</b>.</li>
      <li>Pega la URL y guarda.</li>
    </ol>
  </div>

  <p class="note">Esta URL es como una llave de tu buzón: no la compartas. Tu contraseña viaja cifrada dentro de la URL y no se guarda en nuestro servidor; tus correos pasan por él solo mientras Claude los consulta. Para anular la URL, cambia la contraseña de tu correo.</p>
  <p class="note">Este conector es gratuito y de código abierto (licencia MIT): <a href="${REPO_URL}" target="_blank" rel="noopener" style="color:var(--accent)">ver el código en GitHub</a> o instalarlo en tu propio equipo.</p>
</main>
<script>
  const $ = (id) => document.getElementById(id);
  $('f').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    $('e').textContent = '';
    $('b').disabled = true;
    try {
      const res = await fetch('${basePath}/crear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: $('email').value, password: $('password').value,
          host: $('host').value, readOnly: $('readOnly').checked,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo crear la URL.');
      $('u').value = data.url;
      $('r').style.display = 'block';
      $('password').value = '';
      $('r').scrollIntoView({ behavior: 'smooth' });
    } catch (err) {
      $('e').textContent = err.message;
    } finally {
      $('b').disabled = false;
    }
  });
  $('c').addEventListener('click', async () => {
    await navigator.clipboard.writeText($('u').value);
    $('c').textContent = 'Copiada';
  });
</script>
</body>
</html>`;
}
