import { Request, Response } from 'express';
import * as contacto from '../services/contacto.service';
import { clientIp } from '../utils/request';
import { permitir } from '../utils/rateLimit';
import { errorResponse, successResponse } from '../utils/response.utils';

/** POST /api/contacto — formulario de contacto general del sitio (reCAPTCHA) */
export const enviar = async (req: Request, res: Response) => {
  const b = req.body ?? {};
  const ip = clientIp(req);
  res.set('Cache-Control', 'no-store');

  // Trampa para robots: el campo "web" está oculto y una persona nunca lo completa
  if (typeof b.web === 'string' && b.web.trim() !== '') return res.status(204).end();
  if (!permitir(`contacto:${ip}`, 5, 3_600_000)) return res.status(429).json(errorResponse('Demasiados mensajes. Probá de nuevo más tarde.'));

  try {
    const r = await contacto.guardarContacto(b, ip);
    if (r.ok) return res.status(201).json(successResponse({ enviado: true }, 'Mensaje enviado'));
    const status = { invalida: 400, captcha: 422, 'no-configurado': 503, servicio: 503 }[r.codigo];
    if (r.codigo === 'no-configurado') console.error('RECAPTCHA_SECRET no está configurada: el formulario de contacto no puede enviar mensajes.');
    return res.status(status).json({ ...errorResponse(r.mensaje), codigo: r.codigo });
  } catch (error) {
    console.error('Error guardando el mensaje de contacto:', error);
    return res.status(500).json(errorResponse('No se pudo enviar el mensaje'));
  }
};
