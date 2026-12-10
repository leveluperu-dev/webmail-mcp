import { ImapFlow } from 'imapflow';
import nodemailer from 'nodemailer';
import MailComposer from 'nodemailer/lib/mail-composer/index.js';
import { simpleParser } from 'mailparser';
import { assertMailConfigured } from './config.js';

// Abre una conexión IMAP, ejecuta `fn` y cierra siempre.
async function withImap(config, fn) {
  assertMailConfigured(config);
  const client = new ImapFlow({
    host: config.imap.host,
    port: config.imap.port,
    secure: config.imap.secure,
    auth: { user: config.user, pass: config.password },
    tls: { rejectUnauthorized: config.imap.rejectUnauthorized },
    logger: false,
  });
  // Sin este listener, un corte de red tumbaría el proceso entero.
  client.on('error', () => {});
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.logout().catch(() => {});
  }
}

async function withMailbox(config, folder, fn) {
  return withImap(config, async (client) => {
    const lock = await client.getMailboxLock(folder);
    try {
      return await fn(client);
    } finally {
      lock.release();
    }
  });
}

function formatAddresses(list) {
  return (list || [])
    .map((a) => (a.name ? `${a.name} <${a.address}>` : a.address))
    .filter(Boolean)
    .join(', ');
}

// Busca una carpeta especial (Enviados, Papelera, Borradores) por su marca
// IMAP y, si el servidor no la anuncia, por nombres habituales.
async function findSpecialFolder(client, specialUse, names) {
  const folders = await client.list();
  const byFlag = folders.find((f) => f.specialUse === specialUse);
  if (byFlag) return byFlag.path;
  const wanted = names.map((n) => n.toLowerCase());
  const byName = folders.find(
    (f) => wanted.includes(f.name.toLowerCase()) || wanted.includes(f.path.toLowerCase())
  );
  return byName ? byName.path : null;
}

const SENT_NAMES = ['Sent', 'INBOX.Sent', 'Sent Items', 'Sent Messages', 'Enviados'];
const TRASH_NAMES = ['Trash', 'INBOX.Trash', 'Deleted Items', 'Deleted Messages', 'Papelera'];
const DRAFT_NAMES = ['Drafts', 'INBOX.Drafts', 'Borradores'];

export async function listFolders(config) {
  return withImap(config, async (client) => {
    const folders = await client.list();
    const result = [];
    for (const f of folders) {
      const entry = { path: f.path, name: f.name, specialUse: f.specialUse || null };
      if (!f.flags?.has('\\Noselect')) {
        try {
          const status = await client.status(f.path, { messages: true, unseen: true });
          entry.messages = status.messages;
          entry.unseen = status.unseen;
        } catch {
          // Algunas carpetas no permiten STATUS; se listan igual.
        }
      }
      result.push(entry);
    }
    return result;
  });
}

export async function searchEmails(config, opts) {
  const { folder, limit } = opts;
  const query = {};
  if (opts.from) query.from = opts.from;
  if (opts.to) query.to = opts.to;
  if (opts.subject) query.subject = opts.subject;
  if (opts.text) query.body = opts.text;
  if (opts.since) query.since = new Date(opts.since);
  if (opts.before) query.before = new Date(opts.before);
  if (opts.unread_only) query.seen = false;
  if (Object.keys(query).length === 0) query.all = true;

  return withMailbox(config, folder, async (client) => {
    const found = await client.search(query, { uid: true });
    const uids = Array.isArray(found) ? found : [];
    // Los UID crecen con el tiempo: los últimos son los más recientes.
    const selected = uids.sort((a, b) => a - b).slice(-limit);
    const messages = [];
    if (selected.length) {
      for await (const msg of client.fetch(
        selected,
        { envelope: true, flags: true, size: true, internalDate: true },
        { uid: true }
      )) {
        messages.push({
          uid: msg.uid,
          date: (msg.envelope?.date || msg.internalDate)?.toISOString?.() || null,
          from: formatAddresses(msg.envelope?.from),
          to: formatAddresses(msg.envelope?.to),
          subject: msg.envelope?.subject || '(sin asunto)',
          unread: !msg.flags?.has('\\Seen'),
          flagged: Boolean(msg.flags?.has('\\Flagged')),
          size: msg.size,
        });
      }
    }
    messages.sort((a, b) => b.uid - a.uid);
    return { folder, total_matches: uids.length, returned: messages.length, messages };
  });
}

function htmlToText(html) {
  return html
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function readEmail(config, { folder, uid, max_chars, mark_as_read }) {
  return withMailbox(config, folder, async (client) => {
    const msg = await client.fetchOne(String(uid), { source: true, flags: true }, { uid: true });
    if (!msg || !msg.source) {
      throw new Error(`No existe un correo con UID ${uid} en la carpeta "${folder}".`);
    }
    const parsed = await simpleParser(msg.source);
    let body = parsed.text || (parsed.html ? htmlToText(parsed.html) : '');
    const truncated = body.length > max_chars;
    if (truncated) body = body.slice(0, max_chars);
    if (mark_as_read && !config.readOnly) {
      await client.messageFlagsAdd(String(uid), ['\\Seen'], { uid: true });
    }
    return {
      uid,
      folder,
      message_id: parsed.messageId || null,
      date: parsed.date ? parsed.date.toISOString() : null,
      from: parsed.from?.text || '',
      to: parsed.to?.text || '',
      cc: parsed.cc?.text || '',
      reply_to: parsed.replyTo?.text || '',
      subject: parsed.subject || '(sin asunto)',
      unread: !msg.flags?.has('\\Seen'),
      body,
      body_truncated: truncated,
      attachments: (parsed.attachments || []).map((a) => ({
        filename: a.filename || '(sin nombre)',
        content_type: a.contentType,
        size: a.size,
      })),
    };
  });
}

function fromHeader(config) {
  return config.fromName ? { name: config.fromName, address: config.from } : config.from;
}

function splitAddresses(value) {
  if (!value) return [];
  const list = Array.isArray(value) ? value : String(value).split(/[,;]/);
  return list.map((s) => s.trim()).filter(Boolean);
}

// Construye el mensaje una sola vez para que lo enviado por SMTP y lo
// guardado en "Enviados" sean exactamente el mismo correo.
async function buildMessage(config, opts) {
  const mail = {
    from: fromHeader(config),
    to: splitAddresses(opts.to),
    cc: splitAddresses(opts.cc),
    bcc: splitAddresses(opts.bcc),
    subject: opts.subject,
    text: opts.body,
  };
  if (opts.html) mail.html = opts.html;

  if (opts.in_reply_to_uid) {
    const original = await withMailbox(config, opts.reply_folder, (client) =>
      client.fetchOne(String(opts.in_reply_to_uid), { envelope: true }, { uid: true })
    );
    if (!original) {
      throw new Error(
        `No existe el correo UID ${opts.in_reply_to_uid} en "${opts.reply_folder}" para responder.`
      );
    }
    const messageId = original.envelope?.messageId;
    if (messageId) {
      mail.inReplyTo = messageId;
      mail.references = messageId;
    }
    if (!/^re:/i.test(mail.subject)) mail.subject = `Re: ${mail.subject}`;
  }

  const raw = await new MailComposer(mail).compile().build();
  const recipients = [...mail.to, ...mail.cc, ...mail.bcc];
  return { mail, raw, recipients };
}

export async function sendEmail(config, opts) {
  assertMailConfigured(config);
  const { mail, raw, recipients } = await buildMessage(config, opts);
  if (!recipients.length) throw new Error('Indica al menos un destinatario en "to".');

  const transporter = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
    auth: { user: config.user, pass: config.password },
    tls: { rejectUnauthorized: config.smtp.rejectUnauthorized },
  });
  const info = await transporter.sendMail({
    envelope: { from: config.from, to: recipients },
    raw,
  });

  // cPanel no guarda copia en "Enviados" al usar SMTP: se guarda por IMAP.
  let savedTo = null;
  let saveError = null;
  try {
    savedTo = await withImap(config, async (client) => {
      const sent = await findSpecialFolder(client, '\\Sent', SENT_NAMES);
      if (!sent) return null;
      await client.append(sent, raw, ['\\Seen']);
      return sent;
    });
  } catch (err) {
    saveError = err.message;
  }

  return {
    sent: true,
    subject: mail.subject,
    accepted: info.accepted || recipients,
    rejected: info.rejected || [],
    saved_to_folder: savedTo,
    ...(saveError ? { save_warning: `Enviado, pero no se pudo guardar copia: ${saveError}` } : {}),
  };
}

export async function saveDraft(config, opts) {
  const { mail, raw } = await buildMessage(config, opts);
  return withImap(config, async (client) => {
    const drafts = await findSpecialFolder(client, '\\Drafts', DRAFT_NAMES);
    if (!drafts) throw new Error('No se encontró la carpeta de borradores en este buzón.');
    await client.append(drafts, raw, ['\\Draft', '\\Seen']);
    return { saved: true, folder: drafts, subject: mail.subject };
  });
}

export async function markEmail(config, { folder, uid, read, flagged }) {
  return withMailbox(config, folder, async (client) => {
    const id = String(uid);
    if (read === true) await client.messageFlagsAdd(id, ['\\Seen'], { uid: true });
    if (read === false) await client.messageFlagsRemove(id, ['\\Seen'], { uid: true });
    if (flagged === true) await client.messageFlagsAdd(id, ['\\Flagged'], { uid: true });
    if (flagged === false) await client.messageFlagsRemove(id, ['\\Flagged'], { uid: true });
    return { uid, folder, read, flagged };
  });
}

export async function moveEmail(config, { folder, uid, destination }) {
  return withMailbox(config, folder, async (client) => {
    const result = await client.messageMove(String(uid), destination, { uid: true });
    if (!result) throw new Error(`No se pudo mover el correo UID ${uid} a "${destination}".`);
    return { moved: true, uid, from: folder, to: destination };
  });
}

// Nunca borra de forma permanente: mueve a la papelera del buzón.
export async function trashEmail(config, { folder, uid }) {
  return withImap(config, async (client) => {
    const trash = await findSpecialFolder(client, '\\Trash', TRASH_NAMES);
    if (!trash) throw new Error('No se encontró la papelera en este buzón; no se borró nada.');
    if (trash === folder) throw new Error('El correo ya está en la papelera.');
    const lock = await client.getMailboxLock(folder);
    try {
      const result = await client.messageMove(String(uid), trash, { uid: true });
      if (!result) throw new Error(`No se pudo mover el correo UID ${uid} a la papelera.`);
    } finally {
      lock.release();
    }
    return { trashed: true, uid, from: folder, to: trash };
  });
}
