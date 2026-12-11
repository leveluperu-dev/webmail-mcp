import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { cpanelConfigured } from './config.js';
import * as mail from './mail.js';
import * as cpanel from './cpanel.js';

// Crea un servidor MCP con las herramientas de uno o varios buzones.
// Con un solo buzón todo funciona como siempre; con varios, cada herramienta
// acepta "account" para elegir desde cuál trabajar.
export function buildServer(input) {
const accounts = Array.isArray(input) ? input : [input];
const config = accounts[0];
const multi = accounts.length > 1;
const names = accounts.map((a) => a.user);
const server = new McpServer(
  { name: 'webmail-mcp', version: '0.5.0' },
  multi
    ? { instructions: `Hay ${accounts.length} cuentas de correo conectadas: ${names.join(', ')}. Usa el parámetro "account" para elegir la cuenta. Para leer, si se omite se usa ${names[0]}. Para enviar o guardar borradores es obligatorio indicarla: si el usuario no dijo desde cuál, pregúntale.` }
    : undefined
);

const accountArg = multi
  ? { account: z.string().optional().describe(`Cuenta de correo a usar: ${names.join(', ')}. Para leer, si se omite se usa ${names[0]}.`) }
  : {};

// Elige la cuenta pedida (correo completo o una parte que identifique solo a una).
function pick(wanted, { write = false, explicit = false } = {}) {
  let account = accounts[0];
  const want = String(wanted || '').trim().toLowerCase();
  if (multi && want) {
    const exact = accounts.filter((a) => a.user.toLowerCase() === want);
    const partial = exact.length ? exact : accounts.filter((a) => a.user.toLowerCase().includes(want));
    if (partial.length !== 1) throw new Error(`No se reconoce la cuenta "${wanted}". Cuentas conectadas: ${names.join(', ')}.`);
    [account] = partial;
  } else if (multi && explicit) {
    throw new Error(`Indica en "account" desde qué cuenta hacerlo (${names.join(', ')}). Si el usuario no lo dijo, pregúntale.`);
  }
  if (write && account.readOnly) throw new Error(`La cuenta ${account.user} está conectada en solo lectura.`);
  return account;
}

// Ejecuta una función de correo sobre la cuenta elegida.
const on = (fn, options) => async (args = {}) => {
  const { account, ...rest } = args;
  const chosen = pick(account, options);
  const result = await fn(chosen, rest);
  return multi ? { account: chosen.user, result } : result;
};

// Envuelve cada herramienta: devuelve JSON y convierte errores en mensajes
// claros, sin exponer nunca la contraseña.
function tool(name, description, inputSchema, handler, annotations = {}) {
  const schema = name.startsWith('cpanel_') || name === 'list_accounts' ? inputSchema : { ...accountArg, ...inputSchema };
  server.registerTool(name, { description, inputSchema: schema, annotations }, async (args) => {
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

if (multi) {
  tool(
    'list_accounts',
    'Lista las cuentas de correo conectadas y si cada una permite enviar o es de solo lectura.',
    {},
    () => accounts.map((a, i) => ({ account: a.user, access: a.readOnly ? 'solo lectura' : 'completo', default_for_reading: i === 0 })),
    READ
  );
}

tool(
  'list_folders',
  'Lista las carpetas del buzón (INBOX, Enviados, Papelera...) con el total de correos y los no leídos.',
  {},
  on((c) => mail.listFolders(c)),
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
  on(mail.searchEmails),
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
  on(mail.readEmail),
  READ
);

if (accounts.some((a) => !a.readOnly)) {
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
    on(mail.sendEmail, { write: true, explicit: true }),
    { destructiveHint: false, openWorldHint: true }
  );

  tool(
    'save_draft',
    'Guarda un borrador en la carpeta Borradores sin enviarlo.',
    { ...composeArgs, to: z.string().default('').describe('Destinatarios separados por coma') },
    on(mail.saveDraft, { write: true, explicit: true })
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
    on(mail.markEmail, { write: true })
  );

  tool(
    'move_email',
    'Mueve un correo a otra carpeta (usa list_folders para ver las rutas exactas).',
    { folder: folderArg, uid: uidArg, destination: z.string().describe('Ruta de la carpeta destino') },
    on(mail.moveEmail, { write: true })
  );

  tool(
    'trash_email',
    'Mueve un correo a la papelera. No borra de forma permanente.',
    { folder: folderArg, uid: uidArg },
    on(mail.trashEmail, { write: true }),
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

return server;
}
