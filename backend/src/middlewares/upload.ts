/**
 * Subida de archivos del panel de anunciantes ("Mis productos", el logo de "Mis datos" y la foto de "Mis
 * noticias"). En memoria (no en disco): se valida y procesa (mediaFs.ts) antes de decidir si se guarda, y
 * solo después de confirmar que el archivo es del cliente autenticado.
 */
import { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { errorResponse } from '../utils/response.utils';

const MB = 1024 * 1024;

export const uploadProducto = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * MB },
}).fields([
  { name: 'imagen', maxCount: 1 },
  { name: 'catalogo', maxCount: 1 },
]);

export const uploadLogo = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * MB },
}).single('logo');

export const uploadNoticia = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * MB },
}).single('imagen');

export const uploadBanner = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * MB },
}).single('imagen');

/** Multer corre antes del handler del controller; si falla (archivo demasiado grande, etc.) se responde
 *  acá con el mismo formato JSON que el resto de la API, en vez de dejar que llegue al error handler
 *  genérico de Express. Se usa como `conSubida(uploadProducto)`, `conSubida(uploadLogo)`, etc. */
type MulterMiddleware = (req: Request, res: Response, cb: (err: unknown) => void) => void;
export const conSubida = (mw: MulterMiddleware) => (req: Request, res: Response, next: NextFunction) => {
  mw(req, res, (err: unknown) => {
    if (err) {
      const codigo = (err as { code?: string }).code;
      const msg = codigo === 'LIMIT_FILE_SIZE' ? 'El archivo es demasiado grande (máximo 10 MB)' : 'No se pudo procesar el archivo subido';
      return res.status(400).json(errorResponse(msg));
    }
    next();
  });
};
