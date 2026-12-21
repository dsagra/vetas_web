import { Request, Response } from 'express';
import { successResponse, errorResponse } from '../utils/response.utils';
import { NotasDirNoConfigurado } from '../utils/mediaFs';
import { conSubida as envolverSubida, uploadNoticia } from '../middlewares/upload';
import { COOKIE_ADMIN } from '../middlewares/adminSesion';
import { COOKIE_SESION } from '../middlewares/anuncianteAuth';
import { verificarClaveAdmin, firmarSesionAdmin, iniciarSesionAdminConGoogle } from '../services/admin-auth.service';
import { firmarSesion, establecerPassword } from '../services/anunciantes-auth.service';
import { randomInt } from 'crypto';
import config from '../config/config';
import { resumen as resumenVetasIa } from '../services/vetas-ia-analytics.service';
import { clientIp } from '../utils/request';
import {
  estadisticasGenerales,
  listarAnunciantes,
  anunciantePorId,
  traficoPorOrigen,
  listarAccesos,
  cambiarAcceso,
  darAccesoPorEmail,
  listarNoticiasAdmin,
  crearNoticiaAdmin,
  actualizarNoticiaAdmin,
  eliminarNoticiaAdmin,
  NoticiaInexistente,
  ValidacionAdmin,
  DatosNoticiaAdmin,
} from '../services/admin-panel.service';
import { listarActividad } from '../services/anunciante-actividad.service';

export const conSubidaNoticia = envolverSubida(uploadNoticia);

const COOKIE_OPTS = { httpOnly: true, secure: true, sameSite: 'lax' as const, path: '/' };

// Intentos fallidos de login por IP: la clave de admin es un único secreto, así que se frena la fuerza
// bruta (10 fallos / 15 min por IP, en memoria — alcanza para una sola instancia de Node).
const fallos = new Map<string, { n: number; hasta: number }>();
const VENTANA = 15 * 60_000;
const MAX_FALLOS = 10;

/** POST /api/admin/panel/login { clave } */
export const login = (req: Request, res: Response) => {
  const ip = clientIp(req) || 'desconocida';
  const previo = fallos.get(ip);
  if (previo && previo.hasta > Date.now() && previo.n >= MAX_FALLOS) {
    return res.status(429).json(errorResponse('Demasiados intentos. Probá de nuevo en unos minutos.'));
  }
  if (!config.adminApiKey || !config.jwtSecret) {
    return res.status(503).json(errorResponse('Falta configurar ADMIN_API_KEY y JWT_SECRET en el servidor'));
  }
  const { clave } = req.body ?? {};
  if (typeof clave !== 'string' || !verificarClaveAdmin(clave)) {
    const vigente = previo && previo.hasta > Date.now() ? previo : { n: 0, hasta: Date.now() + VENTANA };
    fallos.set(ip, { n: vigente.n + 1, hasta: vigente.hasta });
    return res.status(401).json(errorResponse('Clave incorrecta'));
  }
  fallos.delete(ip);
  res.cookie(COOKIE_ADMIN, firmarSesionAdmin(), { ...COOKIE_OPTS, maxAge: 12 * 60 * 60 * 1000 });
  res.json(successResponse({ rol: 'admin' }));
};

/** POST /api/admin/panel/login-google { idToken } — entra con una cuenta de Google que tenga ES_ADMIN. */
export const loginGoogle = async (req: Request, res: Response) => {
  const ip = clientIp(req) || 'desconocida';
  const previo = fallos.get(ip);
  if (previo && previo.hasta > Date.now() && previo.n >= MAX_FALLOS) {
    return res.status(429).json(errorResponse('Demasiados intentos. Probá de nuevo en unos minutos.'));
  }
  const idToken = req.body?.idToken;
  if (typeof idToken !== 'string' || !idToken) return res.status(400).json(errorResponse('Falta el token de Google'));
  if (!config.jwtSecret) return res.status(503).json(errorResponse('Falta configurar JWT_SECRET en el servidor'));
  try {
    const r = await iniciarSesionAdminConGoogle(idToken);
    if (!r.ok) {
      if (r.codigo !== 'no-configurado') {
        const vigente = previo && previo.hasta > Date.now() ? previo : { n: 0, hasta: Date.now() + VENTANA };
        fallos.set(ip, { n: vigente.n + 1, hasta: vigente.hasta });
      }
      const status = r.codigo === 'no-configurado' ? 503 : r.codigo === 'sin-acceso' ? 403 : 401;
      return res.status(status).json(errorResponse(r.mensaje));
    }
    fallos.delete(ip);
    res.cookie(COOKIE_ADMIN, firmarSesionAdmin(r.uid), { ...COOKIE_OPTS, maxAge: 12 * 60 * 60 * 1000 });
    res.json(successResponse({ rol: 'admin' }));
  } catch (error) {
    fallo(res, error, 'No se pudo iniciar sesión');
  }
};

/** POST /api/admin/panel/logout — también cierra una suplantación de anunciante en curso. */
export const logout = (_req: Request, res: Response) => {
  res.clearCookie(COOKIE_ADMIN, COOKIE_OPTS);
  res.clearCookie(COOKIE_SESION, COOKIE_OPTS);
  res.json(successResponse(null));
};

export const me = (_req: Request, res: Response) => res.json(successResponse({ rol: 'admin' }));

const fallo = (res: Response, error: unknown, defecto: string) => {
  if (error instanceof ValidacionAdmin) return res.status(400).json(errorResponse(error.message));
  if (error instanceof NoticiaInexistente) return res.status(404).json(errorResponse('No existe esa noticia'));
  if (error instanceof NotasDirNoConfigurado) return res.status(503).json(errorResponse(error.message));
  console.error(defecto, error);
  res.status(500).json(errorResponse(defecto));
};

const entero = (v: unknown, defecto: number, min: number, max: number) => {
  const n = parseInt(String(v ?? ''), 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : defecto;
};

/** GET /api/admin/panel/estadisticas?dias=30 */
export const estadisticas = async (req: Request, res: Response) => {
  try {
    res.json(successResponse(await estadisticasGenerales(entero(req.query.dias, 30, 1, 365))));
  } catch (error) {
    fallo(res, error, 'No se pudieron obtener las estadísticas');
  }
};

/** GET /api/admin/panel/anunciantes?q=&activos=1&page=1 */
export const anunciantes = async (req: Request, res: Response) => {
  try {
    const limit = 25;
    const page = entero(req.query.page, 1, 1, 10_000);
    const r = await listarAnunciantes(String(req.query.q ?? ''), req.query.activos === '1', limit, (page - 1) * limit);
    res.json(successResponse({ ...r, page, limit }));
  } catch (error) {
    fallo(res, error, 'No se pudieron obtener los anunciantes');
  }
};

/** GET /api/admin/panel/actividad?q=&cliente=&admin=1&page= — lo que hicieron los anunciantes en su panel. */
export const actividad = async (req: Request, res: Response) => {
  try {
    const limit = 50;
    const page = entero(req.query.page, 1, 1, 10_000);
    const cliente = entero(req.query.cliente, 0, 0, 2_000_000_000) || null;
    const r = await listarActividad(String(req.query.q ?? '').trim().slice(0, 100), cliente, req.query.admin === '1', limit, (page - 1) * limit);
    res.json(successResponse({ ...r, page, limit }));
  } catch (error) {
    fallo(res, error, 'No se pudo obtener la actividad');
  }
};

/** POST /api/admin/panel/anunciantes/:id/entrar — emite la cookie de sesión de ese anunciante, así todas
 *  las pantallas de /anunciantes/* (estadísticas, datos, productos, noticias, rubros, videos) funcionan
 *  tal cual, sin duplicar ningún endpoint. Dura 4 horas y no hace falta que el cliente tenga contraseña. */
export const entrarComoAnunciante = async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) return res.status(400).json(errorResponse('Id inválido'));
  try {
    const anunciante = await anunciantePorId(id);
    if (!anunciante) return res.status(404).json(errorResponse('No existe ese anunciante'));
    res.cookie(COOKIE_SESION, firmarSesion(anunciante), { ...COOKIE_OPTS, maxAge: 4 * 60 * 60 * 1000 });
    console.log(`[admin-panel] suplantación de anunciante #${id} (${anunciante.empresa}) desde ${clientIp(req)}`);
    res.json(successResponse(anunciante));
  } catch (error) {
    fallo(res, error, 'No se pudo entrar al panel del anunciante');
  }
};

// Sin 0/O, 1/l/I: la contraseña se lee y se pasa por mail o WhatsApp, y esos caracteres se confunden.
const LETRAS_CLAVE = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** POST /api/admin/panel/anunciantes/:id/password — genera una contraseña nueva para el panel de ese cliente
 *  (reemplaza la anterior si ya tenía) y la devuelve UNA sola vez: en la base queda solo el hash. */
export const generarClaveAnunciante = async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) return res.status(400).json(errorResponse('Id inválido'));
  try {
    const anunciante = await anunciantePorId(id);
    if (!anunciante) return res.status(404).json(errorResponse('No existe ese anunciante'));
    const password = Array.from({ length: 12 }, () => LETRAS_CLAVE[randomInt(LETRAS_CLAVE.length)]).join('');
    await establecerPassword(id, password);
    // Nunca se registra la contraseña, solo que se generó.
    console.log(`[admin-panel] contraseña nueva para el anunciante #${id} desde ${clientIp(req)}`);
    res.json(successResponse({ id, password }));
  } catch (error) {
    fallo(res, error, 'No se pudo generar la contraseña');
  }
};

/** GET /api/admin/panel/noticias?q=&propias=1&page=1 */
export const noticias = async (req: Request, res: Response) => {
  try {
    const limit = 20;
    const page = entero(req.query.page, 1, 1, 10_000);
    const r = await listarNoticiasAdmin(String(req.query.q ?? ''), req.query.propias === '1', limit, (page - 1) * limit);
    res.json(successResponse({ ...r, page, limit }));
  } catch (error) {
    fallo(res, error, 'No se pudieron obtener las noticias');
  }
};

/** multipart: se arma un objeto explícito (no se le pasa req.body entero al service). */
const datosDeBody = (req: Request): DatosNoticiaAdmin => {
  const s = (k: string) => (typeof req.body?.[k] === 'string' ? (req.body[k] as string) : undefined);
  return {
    titulo: s('titulo'),
    copete: s('copete'),
    cuerpo: s('cuerpo'),
    tituloEn: s('tituloEn'),
    copeteEn: s('copeteEn'),
    cuerpoEn: s('cuerpoEn'),
    tituloBr: s('tituloBr'),
    copeteBr: s('copeteBr'),
    cuerpoBr: s('cuerpoBr'),
    enHome: s('enHome') === undefined ? undefined : s('enHome') === '1',
  };
};

/** POST /api/admin/panel/noticias (multipart, foto obligatoria) */
export const crearNoticia = async (req: Request, res: Response) => {
  const buf = req.file?.buffer;
  if (!buf) return res.status(400).json(errorResponse('Falta la foto de portada de la noticia'));
  try {
    const id = await crearNoticiaAdmin(datosDeBody(req), buf);
    res.status(201).json(successResponse({ id }, 'Noticia publicada'));
  } catch (error) {
    fallo(res, error, 'No se pudo publicar la noticia');
  }
};

/** POST /api/admin/panel/noticias/:id (multipart, todo opcional) */
export const actualizarNoticia = async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) return res.status(400).json(errorResponse('Id de noticia inválido'));
  try {
    await actualizarNoticiaAdmin(id, datosDeBody(req), req.file?.buffer ?? null);
    res.json(successResponse(null, 'Noticia actualizada'));
  } catch (error) {
    fallo(res, error, 'No se pudo actualizar la noticia');
  }
};

/** POST /api/admin/panel/noticias/:id/eliminar */
export const eliminarNoticia = async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) return res.status(400).json(errorResponse('Id de noticia inválido'));
  try {
    await eliminarNoticiaAdmin(id);
    res.json(successResponse(null, 'Noticia eliminada'));
  } catch (error) {
    fallo(res, error, 'No se pudo eliminar la noticia');
  }
};

/** GET /api/admin/panel/accesos?q=&admins=1&page=1 */
export const accesos = async (req: Request, res: Response) => {
  try {
    const limit = 25;
    const page = entero(req.query.page, 1, 1, 10_000);
    const r = await listarAccesos(String(req.query.q ?? ''), req.query.admins === '1', limit, (page - 1) * limit);
    res.json(successResponse({ ...r, page, limit }));
  } catch (error) {
    fallo(res, error, 'No se pudieron obtener los accesos');
  }
};

/** POST /api/admin/panel/accesos { email } — da acceso a ese email (crea la cuenta pendiente si hace falta). */
export const darAcceso = async (req: Request, res: Response) => {
  try {
    const r = await darAccesoPorEmail(String(req.body?.email ?? ''));
    console.log(`[admin-panel] acceso de administrador otorgado a usuario #${r.id}`);
    res.status(r.creado ? 201 : 200).json(successResponse(r, 'Acceso otorgado'));
  } catch (error) {
    fallo(res, error, 'No se pudo otorgar el acceso');
  }
};

/** POST /api/admin/panel/accesos/:id { admin: boolean } — da o quita el acceso de una cuenta puntual. */
export const cambiarAccesoUsuario = async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) return res.status(400).json(errorResponse('Id inválido'));
  try {
    const admin = req.body?.admin === true;
    if (!(await cambiarAcceso(id, admin))) return res.status(404).json(errorResponse('No existe ese usuario'));
    console.log(`[admin-panel] acceso de administrador ${admin ? 'otorgado a' : 'quitado a'} usuario #${id}`);
    res.json(successResponse(null, admin ? 'Acceso otorgado' : 'Acceso quitado'));
  } catch (error) {
    fallo(res, error, 'No se pudo cambiar el acceso');
  }
};

/** GET /api/admin/panel/trafico?dias=14 — de dónde vienen las sesiones (país, red, IP, navegador, página). */
export const trafico = async (req: Request, res: Response) => {
  try {
    res.json(successResponse(await traficoPorOrigen(entero(req.query.dias, 14, 1, 90))));
  } catch (error) {
    fallo(res, error, 'No se pudo analizar el tráfico');
  }
};

/** GET /api/admin/panel/vetas-ia?dias=30 — embudo de VETAS IA, materiales pedidos, demanda sin proveedor y proveedores. */
export const vetasIa = async (req: Request, res: Response) => {
  try {
    res.json(successResponse(await resumenVetasIa(entero(req.query.dias, 30, 1, 90))));
  } catch (error) {
    fallo(res, error, 'No se pudo cargar la analítica de VETAS IA (¿se corrió sql/create_vetas_ia_analytics.sql?)');
  }
};
