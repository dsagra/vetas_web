/**
 * Punto de entrada para cPanel (Passenger). La app se monta en /web y Apache
 * reescribe /noticias, /en/news y /br/noticias hacia /web/... (ver .htaccess).
 * Acá se quita el prefijo /web para que Astro vea las rutas públicas reales.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

// Duplica stdout/stderr a logs/app.log (además de la consola, que Passenger captura igual pero en este
// hosting ese log es muy difícil de encontrar — ver NEWSLETTER_CRON.md / sesión del 2026-10-02). Con esto
// queda siempre en el mismo lugar predecible, dentro de la carpeta de la app, visible desde File Manager.
(() => {
  try {
    const logDir = path.join(__dirname, 'logs');
    fs.mkdirSync(logDir, { recursive: true });
    const logFile = path.join(logDir, 'app.log');
    try {
      const stat = fs.statSync(logFile);
      if (stat.size > 10 * 1024 * 1024) fs.renameSync(logFile, `${logFile}.1`); // no crece para siempre
    } catch {
      // No existía todavía: nada que rotar.
    }
    const logStream = fs.createWriteStream(logFile, { flags: 'a' });
    for (const stream of [process.stdout, process.stderr]) {
      const original = stream.write.bind(stream);
      stream.write = (chunk, ...args) => {
        try {
          logStream.write(chunk);
        } catch {
          // Si falla la escritura al archivo, no afecta la salida real por consola.
        }
        return original(chunk, ...args);
      };
    }
  } catch {
    // Si no se puede armar el log a archivo (permisos, disco lleno), seguimos solo con la consola.
  }
})();

const PREFIX = '/web';
const CLIENT_DIR = path.join(__dirname, 'dist', 'client');
const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
};

function serveStatic(urlPath, res) {
  const file = path.normalize(path.join(CLIENT_DIR, decodeURIComponent(urlPath)));
  if (!file.startsWith(CLIENT_DIR + path.sep)) return false;
  let stat;
  try { stat = fs.statSync(file); } catch { return false; }
  if (!stat.isFile()) return false;
  const immutable = urlPath.startsWith('/_astro/');
  res.writeHead(200, {
    'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'public, max-age=3600',
  });
  fs.createReadStream(file).pipe(res);
  return true;
}

import('./dist/server/entry.mjs').then(({ handler }) => {
  http
    .createServer((req, res) => {
      const stripped = req.url.startsWith(PREFIX) ? req.url.slice(PREFIX.length) || '/' : req.url;
      req.url = stripped.startsWith('/') ? stripped : '/' + stripped;

      const pathname = req.url.split('?')[0];
      if (pathname.startsWith('/_astro/') && serveStatic(pathname, res)) return;

      handler(req, res, (err) => {
        if (err) console.error(err);
        res.statusCode = err ? 500 : 404;
        res.end(err ? 'Error interno' : 'No encontrado');
      });
    })
    .listen(process.env.PORT || 4321, process.env.HOST || '127.0.0.1');
});
