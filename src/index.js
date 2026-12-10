#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { loadConfig, cpanelConfigured } from './config.js';
import * as mail from './mail.js';
import * as cpanel from './cpanel.js';

const config = loadConfig();

const server = new McpServer({ name: 'webmail-mcp', version: '0.1.0' });

// Envuelve cada herramienta: devuelve JSON y convierte errores en mensajes
// claros, sin exponer nunca la contraseña.
function tool(name, description, inputSchema, handler, annotations = {}) {
  server.registerTool(name, { description, inputSchema, annotations }, async (args) => {
    try {
      const result = await handler(args);
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    } catch (err) {
      return { content: [{ type: 'text', text: `Error: ${explain(err)}` }], isError: true };
    }
  });
}

function explain(err) {
  if (err?.authenticationFailed) {
    return 'El servidor rechazó el usuario o la contraseña (revisa MAIL_USER y MAIL_PASSWORD).';
  }
  if (err?.code === 'ENOTFOUND') {
    return `No se encontró el servidor "${err.hostname}". Revisa MAIL_HOST (suele ser mail.tudominio.com).`;
  }
  if (err?.code === 'ECONNREFUSED' || err?.code === 'ETIMEDOUT') {
    return 'No se pudo conectar con el servidor de correo. Revisa el host y los puertos (IMAP 993, SMTP 465).';
  }
  if (/certificate|self.signed|altnames/i.test(err?.message || '')) {
    return `Problema con el certificado TLS del hosting: ${err.message}. Usa el nombre real del servidor en MAIL_HOST o, si confías en él, MAIL_TLS_REJECT_UNAUTHORIZED=false.`;
  }
  return err?.responseText || err?.message || String(err);
}

const folderArg = z.string().default('INBOX').describe('Carpeta del buzón, por ejemplo INBOX');
const uidArg = z.number().int().positive().describe('UID del correo, tal como lo devuelve search_emails');

const READ = { readOnlyHint: true };

tool(
  'list_folders',
  'Lista las carpetas del buzón (INBOX, Enviados, Papelera...) con el total de correos y los no leídos.',
  {},
  () => mail.listFolders(config),
  READ
);

tool(
  'search_emails',
  'Busca correos en una carpeta. Sin filtros devuelve los más recientes. Devuelve UID, remitente, asunto y fecha; usa read_email para ver el contenido.',
  {
    folder: folderArg,
    from: z.string().optional().describe('Texto del remitente'),
    to: z.string().optional().describe('Texto del destinatario'),
    subject: z.string().optional().describe('Texto contenido en el asunto'),
    text: z.string().optional().describe('Texto contenido en el cuerpo'),
    since: z.string().optional().describe('Desde esta fecha (AAAA-MM-DD)'),
    before: z.string().optional().describe('Antes de esta fecha (AAAA-MM-DD)'),
    unread_only: z.boolean().default(false).describe('Solo no leídos'),
    limit: z.number().int().min(1).max(100).default(20).describe('Máximo de correos a devolver'),
  },
  (args) => mail.searchEmails(config, args),
  READ
);

tool(
  'read_email',
  'Lee un correo completo: cabeceras, cuerpo en texto y la lista de adjuntos (nombre y tamaño).',
  {
    folder: folderArg,
    uid: uidArg,
    max_chars: z.number().int().min(500).max(200000).default(20000).describe('Límite de caracteres del cuerpo'),
    mark_as_read: z.boolean().default(false).describe('Marcar como leído al abrirlo'),
  },
  (args) => mail.readEmail(config, args),
  READ
);

if (!config.readOnly) {
  const composeArgs = {
    to: z.string().describe('Destinatarios separados por coma'),
    subject: z.string().describe('Asunto'),
    body: z.string().describe('Cuerpo en texto plano'),
    html: z.string().optional().describe('Versión HTML opcional del cuerpo'),
    cc: z.string().optional().describe('Con copia, separados por coma'),
    bcc: z.string().optional().describe('Con copia oculta, separados por coma'),
    in_reply_to_uid: z.number().int().positive().optional().describe('UID del correo al que se responde'),
    reply_folder: z.string().default('INBOX').describe('Carpeta donde está el correo al que se responde'),
  };

  tool(
    'send_email',
    'Envía un correo desde la cuenta configurada y guarda copia en Enviados. Confirma con el usuario el destinatario y el texto antes de usarla.',
    composeArgs,
    (args) => mail.sendEmail(config, args),
    { destructiveHint: false, openWorldHint: true }
  );

  tool(
    'save_draft',
    'Guarda un borrador en la carpeta Borradores sin enviarlo.',
    { ...composeArgs, to: z.string().default('').describe('Destinatarios separados por coma') },
    (args) => mail.saveDraft(config, args)
  );

  tool(
    'mark_email',
    'Marca un correo como leído/no leído o destacado/no destacado.',
    {
      folder: folderArg,
      uid: uidArg,
      read: z.boolean().optional().describe('true = leído, false = no leído'),
      flagged: z.boolean().optional().describe('true = destacado, false = quitar destacado'),
    },
    (args) => mail.markEmail(config, args)
  );

  tool(
    'move_email',
    'Mueve un correo a otra carpeta (usa list_folders para ver las rutas exactas).',
    { folder: folderArg, uid: uidArg, destination: z.string().describe('Ruta de la carpeta destino') },
    (args) => mail.moveEmail(config, args)
  );

  tool(
    'trash_email',
    'Mueve un correo a la papelera. No borra de forma permanente.',
    { folder: folderArg, uid: uidArg },
    (args) => mail.trashEmail(config, args),
    { destructiveHint: true }
  );
}

if (cpanelConfigured(config)) {
  tool(
    'cpanel_list_email_accounts',
    'Lista las cuentas de correo del hosting cPanel con su uso de disco y cuota.',
    {},
    () => cpanel.listEmailAccounts(config),
    READ
  );

  tool(
    'cpanel_list_forwarders',
    'Lista los reenvíos de correo configurados en cPanel.',
    { domain: z.string().optional().describe('Dominio a consultar; vacío = todos') },
    (args) => cpanel.listForwarders(config, args.domain),
    READ
  );
}

await server.connect(new StdioServerTransport());
// stdout está reservado para el protocolo MCP: los avisos van por stderr.
console.error(
  `webmail-mcp listo (${config.user || 'sin MAIL_USER'}${config.readOnly ? ', solo lectura' : ''}${
    cpanelConfigured(config) ? ', cPanel activo' : ''
  })`
);
