import { Request, Response } from 'express';
import { buscarProveedoresDeLista, conversar } from '../services/vetas-ia.service';
import { registrar, sidValido } from '../services/vetas-ia-analytics.service';
import { abrirSesion, reservarConsultaDelDia, sesionValida } from '../services/vetas-ia-acceso.service';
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
  // Tope por cuenta (además del de IP): una cuenta no puede gastar la cuota del modelo desde muchas IPs
  const uid = req.usuario!.id;
  if (
    !permitir(`vetas-ia:h:${ip}`, 40, 3_600_000) ||
    !permitir(`vetas-ia:d:${ip}`, 150, 86_400_000) ||
    !permitir(`vetas-ia:uh:${uid}`, 40, 3_600_000) ||
    !permitir(`vetas-ia:ud:${uid}`, 150, 86_400_000)
  ) {
    return res.status(429).json(errorResponse('Llegaste al límite de consultas por ahora. Probá de nuevo más tarde.'));
  }

  if (!sesionValida(b.sesion)) return res.status(401).json({ ...errorResponse('Sesión vencida.'), codigo: 'sesion' });
  if (!reservarConsultaDelDia()) {
    console.error('VETAS IA: se alcanzó el tope diario de consultas (AI_DAILY_MAX_REQUESTS).');
    return res.status(503).json({ ...errorResponse('VETAS IA alcanzó su límite de hoy.'), codigo: 'limite-diario' });
  }

  const r = await conversar(b.messages, parseLang(b.lang), sidValido(b.sid, `ip-${ip}`), uid);
  if (r.ok) return res.json(successResponse(r.datos));

  if (r.codigo === 'no-configurado') {
    console.error('AI_API_KEY no está configurada: VETAS IA no puede responder.');
    return res.status(503).json({ ...errorResponse('VETAS IA no está disponible por ahora.'), codigo: r.codigo });
  }
  if (r.codigo === 'invalida') return res.status(400).json({ ...errorResponse('Mensaje inválido.'), codigo: r.codigo });
  return res.status(502).json({ ...errorResponse('No pude responder ahora. Probá de nuevo en un momento.'), codigo: r.codigo });
};

/** POST /api/vetas-ia/proveedores {materiales:[{nombre,nota,busqueda}], lang, sesion, sid} — busca proveedores para la lista que el visitante confirmó */
export const proveedores = async (req: Request, res: Response) => {
  const b = req.body ?? {};
  const ip = clientIp(req);
  const uid = req.usuario!.id;
  res.set('Cache-Control', 'no-store');

  // No usa el modelo (no gasta cuota de IA), pero sí consultas a la base: tope propio por IP y por cuenta
  if (!permitir(`vetas-ia:ph:${ip}`, 40, 3_600_000) || !permitir(`vetas-ia:puh:${uid}`, 40, 3_600_000)) {
    return res.status(429).json(errorResponse('Llegaste al límite de consultas por ahora. Probá de nuevo más tarde.'));
  }
  if (!sesionValida(b.sesion)) return res.status(401).json({ ...errorResponse('Sesión vencida.'), codigo: 'sesion' });

  const r = await buscarProveedoresDeLista(b.materiales, parseLang(b.lang), sidValido(b.sid, `ip-${ip}`), uid);
  if (r.ok) return res.json(successResponse(r.datos));
  if (r.codigo === 'invalida') return res.status(400).json({ ...errorResponse('Lista inválida.'), codigo: r.codigo });
  return res.status(502).json({ ...errorResponse('No pude buscar proveedores ahora. Probá de nuevo en un momento.'), codigo: r.codigo });
};

/** POST /api/vetas-ia/sesion {token} — canjea un reCAPTCHA invisible por una sesión del chat (dura 2 horas) */
export const sesion = async (req: Request, res: Response) => {
  const ip = clientIp(req);
  res.set('Cache-Control', 'no-store');
  if (!permitir(`vetas-ia:s:${ip}`, 20, 3_600_000)) return res.status(429).json(errorResponse('Demasiados intentos. Probá de nuevo más tarde.'));

  const token = typeof req.body?.token === 'string' ? req.body.token.slice(0, 4000) : '';
  const r = await abrirSesion(token, ip);
  if (r.ok) return res.json(successResponse({ sesion: r.sesion }));

  if (r.codigo === 'no-configurado') {
    console.error('VETAS IA: falta RECAPTCHA_SECRET (o JWT_SECRET) para abrir sesiones; el chat queda cerrado.');
    return res.status(503).json({ ...errorResponse('VETAS IA no está disponible por ahora.'), codigo: r.codigo });
  }
  if (r.codigo === 'servicio') return res.status(503).json({ ...errorResponse('No se pudo verificar reCAPTCHA.'), codigo: r.codigo });
  return res.status(422).json({ ...errorResponse('Verificación reCAPTCHA no superada.'), codigo: r.codigo });
};

/** POST /api/vetas-ia/clic {sid, sesion, proveedor, material} — el visitante abrió la ficha de un proveedor recomendado */
export const clic = async (req: Request, res: Response) => {
  const b = req.body ?? {};
  const ip = clientIp(req);
  res.set('Cache-Control', 'no-store');
  const proveedor = Number(b.proveedor);
  // Respuesta vacía en todos los casos: es medición, no hay nada que el navegador tenga que mostrar
  if (!sesionValida(b.sesion) || !Number.isInteger(proveedor) || proveedor <= 0) return res.status(204).end();
  if (!permitir(`vetas-ia:c:${ip}`, 60, 3_600_000)) return res.status(204).end();
  const material = typeof b.material === 'string' ? b.material.slice(0, 60) : '';
  await registrar([{ tipo: 'provider_click', sid: sidValido(b.sid, `ip-${ip}`), providerId: proveedor, meta: { material, uid: req.usuario!.id } }]);
  return res.status(204).end();
};
