import { Request, Response } from 'express';
import { Lang } from '../types/empresas.types';
import * as empresas from '../services/empresas.service';
import * as conteo from '../services/empresas-conteo.service';
import * as consultas from '../services/consultas.service';
import { clientIp } from '../utils/request';
import { permitir } from '../utils/rateLimit';
import { errorResponse, successResponse } from '../utils/response.utils';

const entero = (v: unknown): number | null => {
  const n = parseInt(String(v ?? ''), 10);
  return Number.isInteger(n) && n > 0 && n < 2_000_000_000 ? n : null;
};

const parseLang = (v: unknown): Lang => (v === 'en' || v === 'br' ? v : 'es');

const contexto = (req: Request, idioma?: unknown): conteo.ContextoVisita => ({
  ip: clientIp(req),
  userAgent: String(req.headers['user-agent'] ?? ''),
  idioma: parseLang(idioma),
  host: String(req.headers.host ?? ''),
});

/** GET /api/empresas — empresas activas (id y nombre) */
export const listado = async (req: Request, res: Response) => {
  const data = await empresas.listarEmpresasActivas();
  res.set('Cache-Control', 'public, max-age=600, stale-while-revalidate=1800').json(successResponse(data));
};

/** GET /api/empresas/:id?lang=es|en|br[&preview=1] */
export const perfil = async (req: Request, res: Response) => {
  const id = entero(req.params.id);
  if (id === null) return res.status(404).json(errorResponse('Empresa no encontrada'));
  const vistaPrevia = req.query.preview === '1';
  const data = await empresas.obtenerPerfil(id, parseLang(req.query.lang), vistaPrevia);
  if (!data) return res.status(404).json(errorResponse('Empresa no encontrada'));
  res.set('Cache-Control', vistaPrevia ? 'no-store' : 'public, max-age=120, stale-while-revalidate=300').json(successResponse(data));
};

/**
 * POST /api/empresas/:id/visita  { c?, p?, inf?, email?, emailemp?, idioma?, referrer? }
 * Cuenta la visita (y la acción del enlace de origen). Responde enseguida y registra en segundo plano.
 */
export const visita = async (req: Request, res: Response) => {
  const id = entero(req.params.id);
  if (id === null) return res.status(404).json(errorResponse('Empresa no encontrada'));
  res.set('Cache-Control', 'no-store').status(204).end();

  const b = req.body ?? {};
  const ctx = contexto(req, b.idioma);
  if (!permitir(`visita:${ctx.ip}`, 120, 60_000)) return;
  const newsletter =
    String(b.inf ?? '') === '1' && typeof b.email === 'string' && b.email.trim() ? { email: b.email, empresa: String(b.emailemp ?? '') } : null;
  conteo
    .registrarVisita(id, ctx, {
      accion: conteo.aAccion(b.c),
      referer: String(b.referrer ?? ''),
      promocion: entero(b.p),
      newsletter,
    })
    .catch((error) => console.error(`No se pudo registrar la visita de la empresa ${id}:`, error));
};

/** GET /api/empresas/:id/ir/web — cuenta el clic y redirige al sitio de la empresa (que sale de la base, no del enlace). */
export const irAlSitio = async (req: Request, res: Response) => {
  const id = entero(req.params.id);
  const sitio = id === null ? null : await empresas.sitioDeEmpresa(id);
  if (id === null || !sitio) return res.status(404).json(errorResponse('Sitio no disponible'));
  res.set('Cache-Control', 'no-store').redirect(302, sitio);
  conteo.registrarClicWeb(id, contexto(req, req.query.i)).catch((error) => console.error(`No se pudo contar el clic web de la empresa ${id}:`, error));
};

/** POST /api/empresas/:id/consulta */
export const consulta = async (req: Request, res: Response) => {
  const id = entero(req.params.id);
  if (id === null) return res.status(404).json(errorResponse('Empresa no encontrada'));
  const b = req.body ?? {};
  const ctx = contexto(req, b.idioma);
  res.set('Cache-Control', 'no-store');

  // Trampa para robots: el campo "web" está oculto y una persona nunca lo completa
  if (typeof b.web === 'string' && b.web.trim() !== '') return res.status(204).end();
  if (!permitir(`consulta:${ctx.ip}`, 5, 3_600_000)) return res.status(429).json(errorResponse('Demasiados mensajes. Probá de nuevo más tarde.'));

  try {
    const r = await consultas.guardarConsulta(id, b, ctx);
    if (r.ok) return res.status(201).json(successResponse({ enviado: true }, 'Mensaje enviado'));
    const status = { invalida: 400, captcha: 422, 'no-encontrada': 404, 'no-configurado': 503, servicio: 503 }[r.codigo];
    if (r.codigo === 'no-configurado') console.error('RECAPTCHA_SECRET no está configurada: el formulario de contacto no puede enviar mensajes.');
    return res.status(status).json({ ...errorResponse(r.mensaje), codigo: r.codigo });
  } catch (error) {
    console.error(`Error guardando la consulta de la empresa ${id}:`, error);
    return res.status(500).json(errorResponse('No se pudo enviar el mensaje'));
  }
};
