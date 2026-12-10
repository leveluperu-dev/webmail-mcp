import crypto from 'node:crypto';

// La URL personal de cada usuario lleva sus datos de correo cifrados con
// AES-256-GCM. El servidor no guarda nada: solo quien tiene MCP_SECRET puede
// descifrar el token, y solo se aceptan tokens creados por este servidor.

function key(secret) {
  if (!secret || secret.length < 32) {
    throw new Error('MCP_SECRET debe tener al menos 32 caracteres.');
  }
  return crypto.createHash('sha256').update(secret).digest();
}

export function sealToken(secret, data) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(secret), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
}

export function openToken(secret, token) {
  try {
    const raw = Buffer.from(token, 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key(secret), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const body = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]);
    return JSON.parse(body.toString('utf8'));
  } catch {
    return null;
  }
}
