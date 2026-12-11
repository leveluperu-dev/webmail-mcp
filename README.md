# webmail-mcp

Conecta el correo de **cualquier hosting** con Claude. Si tu hosting tiene webmail (cPanel, Plesk, DirectAdmin, Roundcube, Zimbra...), tiene IMAP y SMTP, y eso es todo lo que este servidor MCP necesita.

Hecho por [Level Up Peru](https://github.com/leveluperu-dev). Gratis y de código abierto (MIT).

**Pruébalo sin instalar nada:** añade en Claude el conector `https://mcp.leveluperu.com/mail/mcp` e inicia sesión con tu correo. Detalles en [mcp.leveluperu.com/mail](https://mcp.leveluperu.com/mail/).

> **English:** `webmail-mcp` is a free, open-source MCP server (Model Context Protocol) that connects any hosting mailbox to Claude over IMAP/SMTP: cPanel, Plesk, DirectAdmin, Roundcube, Zimbra. Search, read, reply, draft and organize email from Claude Desktop, Claude Code or any Claude client with custom connectors. Run it locally over stdio, or self-host the HTTP mode so each user gets a personal connector URL (works on shared cPanel hosting with *Setup Node.js App*). No database, no telemetry; MIT license. Hosted instance: [mcp.leveluperu.com/mail](https://mcp.leveluperu.com/mail/).

## Qué puedes pedirle a Claude

- "¿Qué correos sin leer tengo de clientes esta semana?"
- "Resume el hilo de la cotización de Ana y redacta la respuesta."
- "Mueve todas las facturas de noviembre a la carpeta Contabilidad."
- "¿Qué cuentas de correo del hosting están por llenar su cuota?" (con cPanel)

## Dos maneras de conectarte

| | Instalado en tu equipo | Por URL (sin instalar) |
|---|---|---|
| **Para quién** | Programadores y quien quiera control total | Cualquiera que use Claude |
| **Funciona en** | Claude Desktop y Claude Code | Cualquier Claude que acepte conectores personalizados |
| **Tus correos pasan por** | Solo tu equipo y tu hosting | El servidor que aloja el conector |
| **Qué necesitas** | Node.js | Solo pegar una URL |

### Por URL

Quien aloja el conector (Level Up Peru o tu propio servidor, ver [Alojar tu propio conector](#alojar-tu-propio-conector)) te da **una sola dirección**, igual para todos, por ejemplo `https://mcp.leveluperu.com/mail/mcp`.

1. En Claude: *Configuración → Conectores → Añadir conector personalizado* y pega la dirección.
2. Al conectar, Claude abre la ventana de inicio de sesión del correo. Escribe tu correo y su contraseña y elige acceso completo o solo lectura.
3. Vuelves a Claude ya conectado.

**Varios correos en un mismo conector.** En la ventana de inicio de sesión pulsa *Conectar y agregar otro correo* y suma hasta 8 buzones, cada uno con su alcance (completo o solo lectura). Con más de un buzón aparece la herramienta `list_accounts`, todas aceptan el parámetro `account` y para enviar hay que indicar desde qué cuenta. Como no hay base de datos, para agregar o quitar un correo más adelante se desconecta el conector y se inicia sesión de nuevo.

Si prefieres un conector separado por correo, añade un número o un nombre al final de la dirección (`/mcp/2`, `/mcp/ventas`): las aplicaciones no aceptan la misma dirección dos veces.

La web del conector no pide la contraseña: solo se escribe en esa ventana de inicio de sesión (OAuth 2.1 con PKCE). No hay base de datos; la contraseña va cifrada dentro de la credencial que guarda tu aplicación de IA. Para quitar el acceso, desconecta el conector o cambia la contraseña de tu correo.

Funciona con cualquier aplicación compatible con MCP que admita inicio de sesión OAuth. Para las que no lo admiten sigue existiendo la URL personal (`POST /crear` devuelve una dirección `/c/<token>/mcp` con las credenciales cifradas dentro).

### Instalado en tu equipo

```
Claude (en tu equipo)  ──>  webmail-mcp (en tu equipo)  ──IMAP/SMTP──>  tu hosting
```

El servidor corre **en tu propia máquina**. Tu contraseña y tus correos van directo de tu equipo a tu hosting: no pasan por ningún servidor de Level Up Peru ni de terceros. No hay cuenta que crear, ni telemetría, ni costo.

## Instalación local

Necesitas [Node.js 18 o superior](https://nodejs.org).

### Claude Desktop

Abre *Configuración → Desarrollador → Editar configuración* y agrega:

```json
{
  "mcpServers": {
    "webmail": {
      "command": "npx",
      "args": ["-y", "github:leveluperu-dev/webmail-mcp"],
      "env": {
        "MAIL_USER": "tu@tudominio.com",
        "MAIL_PASSWORD": "tu-contraseña-de-correo"
      }
    }
  }
}
```

Reinicia Claude Desktop. Verás las herramientas de `webmail` disponibles.

### Claude Code

```bash
claude mcp add webmail \
  -e MAIL_USER=tu@tudominio.com \
  -e MAIL_PASSWORD=tu-contraseña-de-correo \
  -- npx -y github:leveluperu-dev/webmail-mcp
```

## Configuración

Solo `MAIL_USER` y `MAIL_PASSWORD` son obligatorias. El servidor asume `mail.tudominio.com`, que es lo habitual en cPanel.

| Variable | Para qué sirve | Por defecto |
|---|---|---|
| `MAIL_USER` | Tu dirección de correo (usuario de acceso) | obligatoria |
| `MAIL_PASSWORD` | Contraseña de esa cuenta de correo | obligatoria |
| `MAIL_HOST` | Servidor de correo | `mail.<tu dominio>` |
| `MAIL_FROM` | Dirección del remitente, si tu usuario de acceso no es el correo | `MAIL_USER` |
| `MAIL_FROM_NAME` | Nombre que verán quienes reciban tus correos | vacío |
| `MAIL_READ_ONLY` | `true` = solo leer; desactiva enviar, mover y borrar | `false` |
| `IMAP_HOST` / `IMAP_PORT` / `IMAP_SECURE` | Ajustes IMAP si difieren | host, `993`, TLS |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` | Ajustes SMTP si difieren | host, `465`, TLS |
| `MAIL_TLS_REJECT_UNAUTHORIZED` | `false` acepta certificados que no coinciden (hosting compartido) | `true` |

Los datos exactos de tu hosting están en cPanel → *Cuentas de correo* → *Conectar dispositivos*.

> **Certificado no válido:** en hosting compartido, `mail.tudominio.com` a veces usa el certificado del proveedor. Lo correcto es poner en `MAIL_HOST` el nombre real del servidor (por ejemplo `server123.tuhosting.com`). `MAIL_TLS_REJECT_UNAUTHORIZED=false` también funciona, pero desactiva la verificación del servidor.

### Opcional: funciones de cPanel

Si además quieres que Claude vea las cuentas y reenvíos de tu hosting, crea un token en cPanel → *Seguridad* → *Administrar tokens de API* y agrega:

| Variable | Ejemplo |
|---|---|
| `CPANEL_HOST` | `tudominio.com` |
| `CPANEL_USER` | tu usuario de cPanel |
| `CPANEL_TOKEN` | el token generado |
| `CPANEL_PORT` | `2083` (por defecto) |

Las funciones de cPanel son solo de lectura.

## Herramientas

| Herramienta | Qué hace |
|---|---|
| `list_folders` | Carpetas del buzón con total y no leídos |
| `search_emails` | Busca por remitente, asunto, texto, fechas o no leídos |
| `read_email` | Lee un correo completo y lista sus adjuntos |
| `send_email` | Envía (o responde) y guarda copia en Enviados |
| `save_draft` | Guarda un borrador sin enviar |
| `mark_email` | Leído / no leído, destacado |
| `move_email` | Mueve a otra carpeta |
| `trash_email` | Mueve a la papelera (nunca borra de forma permanente) |
| `cpanel_list_email_accounts` | Cuentas de correo con uso de disco y cuota |
| `cpanel_list_forwarders` | Reenvíos configurados |

## Alojar tu propio conector

Cualquier agencia o proveedor de hosting puede ofrecer el conector por URL a sus clientes. Necesitas un servidor con Node.js 18+ y **HTTPS** (un VPS, o cPanel con *Setup Node.js App*).

```bash
git clone https://github.com/leveluperu-dev/webmail-mcp.git
cd webmail-mcp
npm install --omit=dev
MCP_SECRET="una-cadena-aleatoria-de-al-menos-32-caracteres" PUBLIC_URL="https://mcp.tudominio.com" PORT=3000 npm run http
```

### En cPanel, paso a paso

Tu hosting debe tener **Setup Node.js App** (sección *Software*). Si no aparece, pídelo a tu proveedor o usa un VPS.

1. **Subdominio:** en *Dominios* crea uno, por ejemplo `mcp.tudominio.com`, y comprueba que tenga certificado SSL (*SSL/TLS Status → Run AutoSSL*).
2. **Código:** en *Git Version Control → Create*, clona `https://github.com/leveluperu-dev/webmail-mcp.git` en una carpeta **fuera** de `public_html`, por ejemplo `webmail-mcp`.
3. **Aplicación:** en *Setup Node.js App → Create Application*:
   - Node.js version: 18 o superior (recomendado 20+)
   - Application mode: `Production`
   - Application root: `webmail-mcp`
   - Application URL: `mcp.tudominio.com`
   - Application startup file: `app.cjs`
4. **Variables de entorno** (en la misma pantalla): `MCP_SECRET` (32+ caracteres aleatorios), `PUBLIC_URL` (`https://mcp.tudominio.com`) y, si quieres, `BRAND_NAME`.
5. Pulsa **Run NPM Install** y luego **Restart**.
6. Abre `https://mcp.tudominio.com/health`: debe responder `{"ok":true}`. La dirección que das a tus usuarios es `https://mcp.tudominio.com/mcp`; la portada con las instrucciones está en `https://mcp.tudominio.com/`.

Para generar un `MCP_SECRET`: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Guárdalo: si lo pierdes o lo cambias, todas las conexiones emitidas dejan de funcionar y los usuarios tendrán que iniciar sesión otra vez.

Para actualizar: *Git Version Control → Manage → Pull*, y luego *Restart* en la aplicación.

| Variable | Para qué sirve |
|---|---|
| `MCP_SECRET` | Clave con la que se cifran las URLs (obligatoria, 32+ caracteres). Si la cambias, todas las URLs emitidas dejan de funcionar |
| `PUBLIC_URL` | Dirección pública del servicio, con `https://`. Puede llevar ruta (`https://mcp.tudominio.com/webmail`) para convivir con otras herramientas en el mismo dominio; en cPanel pon esa misma ruta en *Application URL* |
| `PORT` | Puerto local (por defecto `3000`) |
| `BRAND_NAME` | Nombre que aparece en la página |
| `THEME` | `dark` para la versión oscura de la página (por defecto sigue al sistema) |
| `ACCENT_COLOR` | Color de marca de botones y enlaces, en hexadecimal (`#FFE600`) |
| `FONT_CSS_URL` | Hoja de estilos de una tipografía (p. ej. Google Fonts) |
| `NAV_SCRIPT_URL` | Script de tu web que dibuja el menú y el pie, para que la página se vea como parte de tu sitio. Ese script corre en la página donde se escribe la contraseña: usa solo uno tuyo |
| `HUB_URL` | Enlace «Explorar más conectores» hacia tu página de herramientas |
| `INDEXABLE` | `true` para que los buscadores puedan mostrar la página (por defecto lleva `noindex`). Bloquea `/c/`, `/authorize`, `/token`, `/register` y `/mcp` en tu `robots.txt` |

Cómo está protegido:

- No hay base de datos: los datos de cada buzón van cifrados (AES-256-GCM) dentro de la credencial que guarda la aplicación del usuario y solo se descifran en memoria durante cada consulta. Los clientes registrados y los códigos de acceso también son tokens cifrados.
- Inicio de sesión estándar: OAuth 2.1 con PKCE (S256), registro dinámico de clientes y metadatos de descubrimiento (RFC 9728 y RFC 8414). La credencial viaja en la cabecera `Authorization`, no en la dirección.
- Solo se entrega una credencial tras comprobar que el buzón acepta la contraseña. El inicio de sesión está limitado por IP y no se permiten servidores de correo en redes privadas.
- La pantalla de inicio de sesión muestra qué aplicación pide el acceso y a dónde volverá, y no redirige a direcciones que la aplicación no registró.
- Si publicas el conector en una subcarpeta (`PUBLIC_URL=https://mcp.tudominio.com/mail`), reenvía a la app las rutas `/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server` y `/.well-known/openid-configuration` de la raíz del dominio: algunas aplicaciones las buscan ahí. En Apache/LiteSpeed: `RewriteRule ^\.well-known/(oauth-protected-resource|oauth-authorization-server|openid-configuration)(/.*)?$ /mail/.well-known/$1 [L]`.
- No se registran direcciones ni contenidos. Si usas el modo de URL personal, configura tu proxy para **no guardar las rutas `/c/...` en los logs de acceso**, porque contienen la llave.

Quien aloja el conector ve pasar el tráfico de correo de sus usuarios: ofrécelo solo con HTTPS y cuida `MCP_SECRET` como una contraseña maestra.

## Seguridad

- En modo local, las credenciales se quedan en tu equipo, en la configuración de Claude.
- Usa `MAIL_READ_ONLY=true` si solo quieres que Claude lea.
- Claude te pide aprobación antes de usar cada herramienta; revisa destinatario y texto antes de aprobar un envío.
- Los correos que recibes son contenido de terceros: no apruebes acciones que un correo "le pida" a Claude.

## Limitaciones actuales

- No descarga adjuntos ni los envía (solo los lista).
- Las funciones de cPanel solo están en el modo local.
- El modo por URL usa una URL secreta en lugar de inicio de sesión OAuth.

## Contribuir

Las ideas, reportes y pull requests son bienvenidos en [Issues](https://github.com/leveluperu-dev/webmail-mcp/issues).

## Licencia

MIT. cPanel, Plesk y DirectAdmin son marcas de sus respectivos dueños; este proyecto no está afiliado a ellos.
