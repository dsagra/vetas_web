import { Request, Response } from 'express';
import * as suscripcion from '../services/suscripcion.service';
import { clientIp } from '../utils/request';
import { permitir } from '../utils/rateLimit';
import { errorResponse, successResponse } from '../utils/response.utils';

/** POST /api/suscripcion — alta al newsletter (reCAPTCHA) */
export const suscribir = async (req: Request, res: Response) => {
  const b = req.body ?? {};
  const ip = clientIp(req);
  res.set('Cache-Control', 'no-store');

  // Trampa para bots: el campo "telefono" no existe en el formulario real (no se pide teléfono acá),
  // solo lo completan bots que rellenan cualquier input que encuentran. Una persona nunca lo ve ni lo llena.
  if (typeof b.telefono === 'string' && b.telefono.trim() !== '') return res.status(204).end();
  if (!permitir(`suscripcion:${ip}`, 5, 3_600_000)) return res.status(429).json(errorResponse('Demasiados intentos. Probá de nuevo más tarde.'));

  try {
    const r = await suscripcion.suscribir(b, ip);
    if (r.ok) return res.status(201).json(successResponse({ yaEstaba: r.yaEstaba }, r.yaEstaba ? 'Ya estabas suscripto' : 'Suscripción exitosa'));
    const status = { invalida: 400, captcha: 422, 'no-configurado': 503, servicio: 503 }[r.codigo];
    if (r.codigo === 'no-configurado') console.error('RECAPTCHA_SECRET no está configurada: la suscripción no puede procesarse.');
    return res.status(status).json({ ...errorResponse(r.mensaje), codigo: r.codigo });
  } catch (error) {
    console.error('Error guardando la suscripción:', error);
    return res.status(500).json(errorResponse('No se pudo procesar la suscripción'));
  }
};

/** POST /api/suscripcion/baja { token } */
export const baja = async (req: Request, res: Response) => {
  const token = typeof req.body?.token === 'string' ? req.body.token : '';
  res.set('Cache-Control', 'no-store');
  try {
    const ok = await suscripcion.darDeBaja(token);
    if (!ok) return res.status(404).json(errorResponse('No encontramos esa suscripción (puede que ya estuviera dada de baja)'));
    return res.json(successResponse(null, 'Baja confirmada'));
  } catch (error) {
    console.error('Error dando de baja la suscripción:', error);
    return res.status(500).json(errorResponse('No se pudo procesar la baja'));
  }
};
