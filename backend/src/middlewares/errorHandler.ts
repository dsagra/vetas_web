import { Request, Response, NextFunction } from 'express';

export const errorHandler = (
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  console.error('Error:', err);

  const statusCode = res.statusCode !== 200 ? res.statusCode : 500;

  const isProd = process.env.NODE_ENV === 'production';
  res.status(statusCode).json({
    success: false,
    // En producción no se exponen detalles internos (SQL, host, etc.)
    message: isProd && statusCode >= 500 ? 'Error interno del servidor' : err.message || 'Error interno del servidor',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};
