import { Request, Response, NextFunction } from 'express';
import { leerSesion, SesionAnunciante } from '../services/anunciantes-auth.service';

export const COOKIE_SESION = 'vetas_anunciante';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      anunciante?: SesionAnunciante;
    }
  }
}

/** Exige sesión válida (cookie httpOnly). El client_id SIEMPRE sale de acá, nunca de la URL/body: así un
 *  anunciante autenticado no puede pedir las estadísticas de otro con solo cambiar un id en el pedido. */
export const requireAnunciante = (req: Request, res: Response, next: NextFunction) => {
  const sesion = leerSesion(req.cookies?.[COOKIE_SESION]);
  if (!sesion) {
    return res.status(401).json({ success: false, message: 'No autenticado' });
  }
  req.anunciante = sesion;
  next();
};
