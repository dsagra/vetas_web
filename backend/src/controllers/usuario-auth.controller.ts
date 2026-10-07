import { Request, Response } from 'express';
import { iniciarSesionConGoogle, firmarSesion } from '../services/usuario-auth.service';
import { COOKIE_SESION_USUARIO } from '../middlewares/usuarioAuth';
import { successResponse, errorResponse } from '../utils/response.utils';
import { clientIp } from '../utils/request';
import type { LangSuscripcion } from '../services/suscripcion.service';

const COOKIE_OPTS = {
  httpOnly: true,
  secure: true,
  sameSite: 'lax' as const,
  maxAge: 30 * 24 * 60 * 60 * 1000, // 30 días, igual que la duración del token
  path: '/',
};

/** POST /api/auth/google { idToken, idioma } — idToken es lo que entrega el botón de Google en el
 *  navegador; idioma es el de la página donde se registró (se usa para el newsletter, ver abajo). */
export const google = async (req: Request, res: Response) => {
  const idToken = req.body?.idToken;
  if (typeof idToken !== 'string' || !idToken) {
    return res.status(400).json(errorResponse('Falta el token de Google'));
  }
  const idiomaRaw = String(req.body?.idioma ?? '');
  const idioma: LangSuscripcion = idiomaRaw === 'en' || idiomaRaw === 'br' ? idiomaRaw : 'es';
  try {
    const r = await iniciarSesionConGoogle(idToken, idioma, clientIp(req));
    if (!r.ok) {
      const status = r.codigo === 'no-configurado' ? 503 : 401;
      return res.status(status).json(errorResponse(r.mensaje));
    }
    res.cookie(COOKIE_SESION_USUARIO, firmarSesion(r.sesion), COOKIE_OPTS);
    // `nuevo` no entra en la cookie firmada (firmarSesion arriba usa solo r.sesion): es solo para que el
    // navegador distinga alta de re-login al medir.
    res.json(successResponse({ ...r.sesion, nuevo: r.nuevo }));
  } catch (error) {
    console.error('Error en login con Google:', error);
    res.status(500).json(errorResponse('No se pudo iniciar sesión'));
  }
};

/** POST /api/auth/logout */
export const logout = (_req: Request, res: Response) => {
  res.clearCookie(COOKIE_SESION_USUARIO, { ...COOKIE_OPTS, maxAge: undefined });
  res.json(successResponse(null));
};

/** GET /api/auth/me — null si no hay sesión (no es un error, es un estado normal para un visitante).
 *  Nunca se cachea: el header y el popup de registro dependen de que esto siempre refleje el estado
 *  real, no una respuesta vieja de antes de loguearse. */
export const me = (req: Request, res: Response) => {
  res.set('Cache-Control', 'no-store');
  res.json(successResponse(req.usuario ?? null));
};
