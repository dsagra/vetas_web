import { Request, Response, NextFunction } from 'express';
import { leerSesion, SesionUsuario } from '../services/usuario-auth.service';

export const COOKIE_SESION_USUARIO = 'vetas_usuario';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      usuario?: SesionUsuario;
    }
  }
}

/** Exige sesión válida (cookie httpOnly). Todavía no la usa ninguna ruta — queda lista para cuando haya
 *  alguna función que requiera estar logueado (favoritos, comentarios, etc.). */
export const requireUsuario = (req: Request, res: Response, next: NextFunction) => {
  const sesion = leerSesion(req.cookies?.[COOKIE_SESION_USUARIO]);
  if (!sesion) {
    return res.status(401).json({ success: false, message: 'No autenticado' });
  }
  req.usuario = sesion;
  next();
};

/** No exige sesión: si hay cookie válida, la adjunta; si no, sigue igual (req.usuario queda undefined).
 *  Para páginas públicas que solo quieren saber "¿está logueado o no?" sin bloquear a quien no lo esté. */
export const usuarioOpcional = (req: Request, _res: Response, next: NextFunction) => {
  const sesion = leerSesion(req.cookies?.[COOKIE_SESION_USUARIO]);
  if (sesion) req.usuario = sesion;
  next();
};
