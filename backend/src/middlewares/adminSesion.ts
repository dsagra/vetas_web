import { Request, Response, NextFunction } from 'express';
import { sesionAdminVigente } from '../services/admin-auth.service';

export const COOKIE_ADMIN = 'vetas_admin';

/** Exige la sesión de administrador general (cookie httpOnly emitida por /api/admin/panel/login). */
export const requireAdminSesion = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!(await sesionAdminVigente(req.cookies?.[COOKIE_ADMIN]))) {
      return res.status(401).json({ success: false, message: 'No autenticado' });
    }
    next();
  } catch (error) {
    next(error);
  }
};
