import { Request, Response } from 'express';
import * as anunciar from '../services/anunciar.service';
import { clientIp } from '../utils/request';
import { permitir } from '../utils/rateLimit';
import { errorResponse, successResponse } from '../utils/response.utils';

/** POST /api/anunciar — formulario "Anunciá con nosotros" de la home (reCAPTCHA) */
export const enviar = async (req: Request, res: Response) => {
  const b = req.body ?? {};
  const ip = clientIp(req);
  res.set('Cache-Control', 'no-store');

  // Trampa para robots: el campo "nota" está oculto y una persona nunca lo completa
  if (typeof b.nota === 'string' && b.nota.trim() !== '') return res.status(204).end();
  if (!permitir(`anunciar:${ip}`, 5, 3_600_000)) return res.status(429).json(errorResponse('Demasiados mensajes. Probá de nuevo más tarde.'));

  try {
    const r = await anunciar.guardarAnuncio(b, ip);
    if (r.ok) return res.status(201).json(successResponse({ enviado: true }, 'Mensaje enviado'));
    const status = { invalida: 400, captcha: 422, 'no-configurado': 503, servicio: 503 }[r.codigo];
    if (r.codigo === 'no-configurado') console.error('RECAPTCHA_SECRET no está configurada: el formulario de anunciantes no puede enviar mensajes.');
    return res.status(status).json({ ...errorResponse(r.mensaje), codigo: r.codigo });
  } catch (error) {
    console.error('Error guardando el lead de anunciante:', error);
    return res.status(500).json(errorResponse('No se pudo enviar el mensaje'));
  }
};
