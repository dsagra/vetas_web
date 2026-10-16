import { Request, Response } from 'express';
import { obtenerConfig } from '../services/config.service';
import { successResponse } from '../utils/response.utils';

export const getConfig = async (req: Request, res: Response) => {
  const data = await obtenerConfig();
  res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=600').json(successResponse(data));
};
