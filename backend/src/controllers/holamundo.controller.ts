import { Request, Response } from 'express';

/**
 * Controlador simple de prueba
 */
export const holaMundo = (req: Request, res: Response): void => {
  res.json({
    message: '¡Hola Mundo!',
    timestamp: new Date().toISOString(),
    status: 'success',
  });
};
