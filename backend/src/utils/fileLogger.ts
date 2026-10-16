/**
 * Duplica todo lo que se imprime por stdout/stderr (console.log, console.error, y lo que impriman las
 * librerías como Sequelize) a un archivo propio en logs/app.log, además de la consola — Passenger también
 * captura la consola, pero en este hosting ese log es muy difícil de encontrar (ver sesión del 2026-10-02:
 * costó horas ubicarlo). Con esto, el log está siempre en el mismo lugar predecible: la carpeta `logs/`
 * dentro de la carpeta de la app, visible desde File Manager sin tener que buscar nada de Passenger.
 *
 * Se importa esto PRIMERO, antes que cualquier otra cosa, para capturar hasta errores de arranque.
 */
import fs from 'fs';
import path from 'path';

const logDir = path.join(__dirname, '..', '..', 'logs');
try {
  fs.mkdirSync(logDir, { recursive: true });
} catch {
  // Si no se puede crear (permisos, disco lleno), seguimos solo con la consola — nunca por esto se cae la app.
}

const logFile = path.join(logDir, 'app.log');
// Si el archivo ya pasó los 10MB, se arranca uno nuevo en vez de crecer para siempre.
try {
  const stat = fs.statSync(logFile);
  if (stat.size > 10 * 1024 * 1024) fs.renameSync(logFile, `${logFile}.1`);
} catch {
  // No existía todavía: nada que rotar.
}

let logStream: fs.WriteStream | null = null;
try {
  logStream = fs.createWriteStream(logFile, { flags: 'a' });
} catch {
  logStream = null;
}

if (logStream) {
  for (const stream of [process.stdout, process.stderr] as const) {
    const original = stream.write.bind(stream);
    stream.write = ((chunk: unknown, ...args: unknown[]) => {
      try {
        logStream!.write(chunk as string);
      } catch {
        // Si falla la escritura al archivo, no afecta la salida real por consola.
      }
      return original(chunk as never, ...(args as []));
    }) as typeof stream.write;
  }
}
