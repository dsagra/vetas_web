import { Request, Response } from 'express';
import * as tracking from '../services/newsletter-tracking.service';
import config from '../config/config';

const idValido = (v: unknown): number | null => {
  const n = parseInt(String(v ?? ''), 10);
  return Number.isInteger(n) && n > 0 ? n : null;
};

/** GET /api/newsletter/pixel?c=&s= — el píxel de 1x1 que carga el cliente de mail al abrir el newsletter. */
export const pixel = async (req: Request, res: Response) => {
  const campaniaId = idValido(req.query.c);
  const suscriptorId = idValido(req.query.s);
  res.set({ 'Content-Type': 'image/gif', 'Cache-Control': 'no-store, no-cache, must-revalidate', Pragma: 'no-cache' });
  res.status(200).end(tracking.PIXEL_GIF);
  // La respuesta ya salió (el cliente de mail no espera nada más que la imagen): el log de la apertura
  // pasa en segundo plano, y si falla no tiene sentido que la persona vea un error por un píxel invisible.
  if (campaniaId && suscriptorId) {
    tracking.registrarApertura(campaniaId, suscriptorId).catch((error) => console.error('No se pudo registrar la apertura del newsletter:', error));
  }
};

/** GET /api/newsletter/click?c=&s=&u= — cualquier link del mail (salvo el de baja) pasa por acá antes de
 *  llegar al destino real. */
export const click = async (req: Request, res: Response) => {
  const campaniaId = idValido(req.query.c);
  const suscriptorId = idValido(req.query.s);
  const destino = typeof req.query.u === 'string' ? req.query.u : '';
  res.set('Cache-Control', 'no-store');

  // Sin "u" válido (o apuntando afuera de vetas.com) no hay a dónde mandar a la persona: mejor la home
  // que un error, nunca se redirige a un dominio ajeno (ver esUrlPropia).
  const destinoFinal = destino && tracking.esUrlPropia(destino) ? destino : config.media.baseUrl;
  res.redirect(302, destinoFinal);

  if (campaniaId && suscriptorId && destino) {
    tracking.registrarClick(campaniaId, suscriptorId, destino).catch((error) => console.error('No se pudo registrar el clic del newsletter:', error));
  }
};
