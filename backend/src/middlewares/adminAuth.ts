import { Request, Response, NextFunction } from 'express';
import config from '../config/config';

/**
 * Protege /api/analytics/reports/*: antes no tenían ninguna autenticación y devolvían estadísticas
 * por cliente (y hasta el mensaje crudo de MySQL en los errores) a quien sea que las pidiera.
 * Se exige un header "X-Admin-Key" igual a ADMIN_API_KEY. Sin esa variable configurada, las rutas
 * quedan cerradas (fail-closed) en vez de abiertas por defecto.
 */
export const requireAdminKey = (req: Request, res: Response, next: NextFunction) => {
  if (!config.adminApiKey) {
    return res.status(503).json({ success: false, message: 'Reportes no disponibles: falta configurar ADMIN_API_KEY' });
  }
  const clave = req.get('x-admin-key');
  if (clave !== config.adminApiKey) {
    return res.status(401).json({ success: false, message: 'No autorizado' });
  }
  next();
};
