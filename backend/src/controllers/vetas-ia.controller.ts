import { Request, Response } from 'express';
import { conversar } from '../services/vetas-ia.service';
import { clientIp } from '../utils/request';
import { permitir } from '../utils/rateLimit';
import { errorResponse, successResponse } from '../utils/response.utils';
import { Lang } from '../types/search.types';

const parseLang = (v: unknown): Lang => (v === 'en' || v === 'br' ? v : 'es');

/** POST /api/vetas-ia/chat {messages:[{role,content}], lang} — un turno de la conversación con VETAS IA */
export const chat = async (req: Request, res: Response) => {
  const b = req.body ?? {};
  const ip = clientIp(req);
  res.set('Cache-Control', 'no-store');

  // Cada turno gasta cuota del modelo: tope por IP por hora y por día
  if (!permitir(`vetas-ia:h:${ip}`, 40, 3_600_000) || !permitir(`vetas-ia:d:${ip}`, 150, 86_400_000)) {
    return res.status(429).json(errorResponse('Llegaste al límite de consultas por ahora. Probá de nuevo más tarde.'));
  }

  const r = await conversar(b.messages, parseLang(b.lang));
  if (r.ok) return res.json(successResponse(r.datos));

  if (r.codigo === 'no-configurado') {
    console.error('AI_API_KEY no está configurada: VETAS IA no puede responder.');
    return res.status(503).json({ ...errorResponse('VETAS IA no está disponible por ahora.'), codigo: r.codigo });
  }
  if (r.codigo === 'invalida') return res.status(400).json({ ...errorResponse('Mensaje inválido.'), codigo: r.codigo });
  return res.status(502).json({ ...errorResponse('No pude responder ahora. Probá de nuevo en un momento.'), codigo: r.codigo });
};
