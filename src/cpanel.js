import https from 'node:https';
import { cpanelConfigured } from './config.js';

// Llama a la UAPI de cPanel con un token de API (no usa la contraseña).
// Solo se usan funciones de lectura.
function uapi(config, module, fn, params = {}) {
  if (!cpanelConfigured(config)) {
    throw new Error(
      'cPanel no está configurado. Define CPANEL_HOST, CPANEL_USER y CPANEL_TOKEN para usar esta herramienta.'
    );
  }
  const { host, port, user, token, rejectUnauthorized } = config.cpanel;
  const query = new URLSearchParams(params).toString();
  const path = `/execute/${module}/${fn}${query ? `?${query}` : ''}`;

  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        host,
        port,
        path,
        method: 'GET',
        headers: { Authorization: `cpanel ${user}:${token}` },
        rejectUnauthorized,
        timeout: 20000,
      },
      (res) => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          if (res.statusCode === 401 || res.statusCode === 403) {
            return reject(new Error('cPanel rechazó el token (revisa CPANEL_USER y CPANEL_TOKEN).'));
          }
          let json;
          try {
            json = JSON.parse(data);
          } catch {
            return reject(new Error(`cPanel devolvió una respuesta no válida (HTTP ${res.statusCode}).`));
          }
          if (json.status !== 1) {
            return reject(new Error(`cPanel: ${(json.errors || ['error desconocido']).join('; ')}`));
          }
          resolve(json.data);
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error('cPanel no respondió a tiempo.')));
    req.on('error', reject);
    req.end();
  });
}

export async function listEmailAccounts(config) {
  const data = await uapi(config, 'Email', 'list_pops_with_disk');
  return (data || []).map((a) => ({
    email: a.email,
    disk_used_mb: Number(a.diskused) || 0,
    disk_quota: a.diskquota === 'unlimited' ? 'ilimitado' : `${a.diskquota} MB`,
    suspended_login: Boolean(Number(a.suspended_login)),
    suspended_incoming: Boolean(Number(a.suspended_incoming)),
  }));
}

export async function listForwarders(config, domain) {
  const data = await uapi(config, 'Email', 'list_forwarders', domain ? { domain } : {});
  return (data || []).map((f) => ({ from: f.dest, forwards_to: f.forward }));
}
