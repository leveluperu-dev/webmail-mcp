// Página para que cualquier persona cree su URL personal de conexión.
const BRAND = process.env.BRAND_NAME || 'Level Up Peru';

export function renderPage(basePath = '') {
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Conecta tu correo a Claude</title>
<style>
  :root { --bg:#f6f7f9; --card:#fff; --text:#16181d; --muted:#5b6270; --line:#d9dde3; --accent:#1f6feb; --ok:#11734b; --err:#b3261e; }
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
  input[type=email], input[type=password], input[type=text] { width:100%; padding:10px 12px; border:1px solid var(--line); border-radius:8px; background:var(--bg); color:var(--text); font:inherit; }
  .check { display:flex; gap:8px; align-items:center; margin-top:14px; font-weight:400; }
  small { color:var(--muted); display:block; margin-top:4px; }
  button { margin-top:18px; width:100%; padding:12px; border:0; border-radius:8px; background:var(--accent); color:#fff; font:inherit; font-weight:600; cursor:pointer; }
  button:disabled { opacity:.6; cursor:wait; }
  .error { color:var(--err); margin-top:12px; }
  .result { margin-top:16px; display:none; }
  .result h2 { font-size:1.1rem; margin:0 0 8px; color:var(--ok); }
  textarea { width:100%; height:110px; padding:10px; border:1px solid var(--line); border-radius:8px; background:var(--bg); color:var(--text); font:13px/1.4 ui-monospace, Consolas, monospace; word-break:break-all; resize:none; }
  ol { padding-left:20px; margin:12px 0 0; color:var(--muted); }
  .note { font-size:.85rem; margin-top:20px; }
</style>
</head>
<body>
<main>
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
