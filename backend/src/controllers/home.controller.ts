import { Request, Response } from 'express';
import { obtenerHome } from '../services/home.service';
import { Lang } from '../types/home.types';
import { successResponse } from '../utils/response.utils';

const parseLang = (v: unknown): Lang => (v === 'en' || v === 'br' ? v : 'es');

/** GET /api/home?lang=es|en|br — todo lo que necesita la página de inicio, salvo los banners */
export const home = async (req: Request, res: Response) => {
  const data = await obtenerHome(parseLang(req.query.lang));
  res.set('Cache-Control', 'public, max-age=120, stale-while-revalidate=300').json(successResponse(data));
};
