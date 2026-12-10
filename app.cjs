// Archivo de inicio para cPanel ("Setup Node.js App", Phusion Passenger).
// Passenger carga el archivo de inicio con require(), que no admite módulos
// ES directamente; este puente arranca el modo alojado.
import('./src/http.js').catch((err) => {
  console.error('No se pudo iniciar webmail-mcp:', err);
  process.exit(1);
});
