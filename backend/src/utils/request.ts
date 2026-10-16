import { Request } from 'express';

/**
 * IP del visitante. Detrás de Apache/Passenger la conexión llega por un socket local, así que la IP real
 * viaja en un encabezado (se verifica con GET /api/health/cliente después de cada despliegue).
 */
export const clientIp = (req: Request): string => {
  const xff = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
  const real = String(req.headers['x-real-ip'] ?? '').trim();
  const raw = xff || real || req.socket?.remoteAddress || '';
  return raw.replace(/^::ffff:/, '').slice(0, 100);
};

// Rastreadores, monitores y previsualizadores de enlaces: no son visitas de personas
const BOT =
  /bot|spider|crawl|slurp|facebookexternalhit|headless|lighthouse|pingdom|uptime|monitor|preview|curl|wget|python|httpclient|okhttp|java\/|go-http|libwww|scrapy/i;

export const esBot = (userAgent: string | undefined): boolean => !userAgent || BOT.test(userAgent);
