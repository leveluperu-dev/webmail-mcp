#!/usr/bin/env node
// Modo local: Claude lanza este proceso en el equipo del usuario (stdio).
// Con "webmail-mcp http" arranca el modo alojado (ver src/http.js).
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { loadConfig, cpanelConfigured } from './config.js';
import { buildServer } from './server.js';

if (process.argv[2] === 'http') {
  await import('./http.js');
} else {
  const config = loadConfig();
  await buildServer(config).connect(new StdioServerTransport());
  // stdout está reservado para el protocolo MCP: los avisos van por stderr.
  console.error(
    `webmail-mcp listo (${config.user || 'sin MAIL_USER'}${config.readOnly ? ', solo lectura' : ''}${
      cpanelConfigured(config) ? ', cPanel activo' : ''
    })`
  );
}
