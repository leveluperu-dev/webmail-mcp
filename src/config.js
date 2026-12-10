// Lee la configuración desde variables de entorno.
// Las credenciales nunca salen de la máquina del usuario: el servidor MCP
// corre en local y habla directo con el hosting por IMAP/SMTP.

const env = process.env;

function bool(value, fallback) {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'si', 'sí', 'on'].includes(String(value).toLowerCase());
}

function int(value, fallback) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

export function loadConfig() {
  const user = env.MAIL_USER || '';
  const password = env.MAIL_PASSWORD || '';
  const domain = user.includes('@') ? user.split('@')[1] : '';
  // En cPanel, DirectAdmin y Plesk el servidor de correo suele ser mail.<dominio>.
  const defaultHost = env.MAIL_HOST || (domain ? `mail.${domain}` : '');

  const imapPort = int(env.IMAP_PORT, 993);
  const smtpPort = int(env.SMTP_PORT, 465);
  const rejectUnauthorized = bool(env.MAIL_TLS_REJECT_UNAUTHORIZED, true);

  return {
    user,
    password,
    // Dirección del remitente; solo hace falta si el usuario de acceso no es el correo.
    from: env.MAIL_FROM || user,
    fromName: env.MAIL_FROM_NAME || '',
    readOnly: bool(env.MAIL_READ_ONLY, false),
    imap: {
      host: env.IMAP_HOST || defaultHost,
      port: imapPort,
      secure: bool(env.IMAP_SECURE, imapPort === 993),
      rejectUnauthorized,
    },
    smtp: {
      host: env.SMTP_HOST || defaultHost,
      port: smtpPort,
      secure: bool(env.SMTP_SECURE, smtpPort === 465),
      rejectUnauthorized,
    },
    cpanel: {
      host: env.CPANEL_HOST || '',
      port: int(env.CPANEL_PORT, 2083),
      user: env.CPANEL_USER || '',
      token: env.CPANEL_TOKEN || '',
      rejectUnauthorized,
    },
  };
}

export function assertMailConfigured(config) {
  const missing = [];
  if (!config.user) missing.push('MAIL_USER');
  if (!config.password) missing.push('MAIL_PASSWORD');
  if (!config.imap.host) missing.push('MAIL_HOST');
  if (missing.length) {
    throw new Error(
      `Falta configurar: ${missing.join(', ')}. Define esas variables de entorno en la configuración del servidor MCP.`
    );
  }
}

export function cpanelConfigured(config) {
  return Boolean(config.cpanel.host && config.cpanel.user && config.cpanel.token);
}
