# webmail-mcp

Conecta el correo de **cualquier hosting** con Claude. Si tu hosting tiene webmail (cPanel, Plesk, DirectAdmin, Roundcube, Zimbra...), tiene IMAP y SMTP, y eso es todo lo que este servidor MCP necesita.

Hecho por [Level Up Peru](https://github.com/leveluperu). Gratis y de código abierto (MIT).

## Qué puedes pedirle a Claude

- "¿Qué correos sin leer tengo de clientes esta semana?"
- "Resume el hilo de la cotización de Ana y redacta la respuesta."
- "Mueve todas las facturas de noviembre a la carpeta Contabilidad."
- "¿Qué cuentas de correo del hosting están por llenar su cuota?" (con cPanel)

## Cómo funciona

```
Claude (en tu equipo)  ──>  webmail-mcp (en tu equipo)  ──IMAP/SMTP──>  tu hosting
```

El servidor corre **en tu propia máquina**. Tu contraseña y tus correos van directo de tu equipo a tu hosting: no pasan por ningún servidor de Level Up Peru ni de terceros. No hay cuenta que crear, ni telemetría, ni costo.

## Instalación

Necesitas [Node.js 18 o superior](https://nodejs.org).

### Claude Desktop

Abre *Configuración → Desarrollador → Editar configuración* y agrega:

```json
{
  "mcpServers": {
    "webmail": {
      "command": "npx",
      "args": ["-y", "github:leveluperu/webmail-mcp"],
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
  -- npx -y github:leveluperu/webmail-mcp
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

## Seguridad

- Las credenciales se quedan en tu equipo, en la configuración de Claude.
- Usa `MAIL_READ_ONLY=true` si solo quieres que Claude lea.
- Claude te pide aprobación antes de usar cada herramienta; revisa destinatario y texto antes de aprobar un envío.
- Los correos que recibes son contenido de terceros: no apruebes acciones que un correo "le pida" a Claude.

## Limitaciones actuales

- No descarga adjuntos ni los envía (solo los lista).
- Funciona con clientes que ejecutan servidores MCP locales (Claude Desktop, Claude Code). No es un conector remoto para claude.ai en el navegador.

## Contribuir

Las ideas, reportes y pull requests son bienvenidos en [Issues](https://github.com/leveluperu/webmail-mcp/issues).

## Licencia

MIT. cPanel, Plesk y DirectAdmin son marcas de sus respectivos dueños; este proyecto no está afiliado a ellos.
