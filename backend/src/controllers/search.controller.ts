import { Request, Response } from 'express';
import { buscarGlobal } from '../services/search.service';
import { Lang } from '../types/search.types';
import { successResponse } from '../utils/response.utils';

const parseLang = (v: unknown): Lang => (v === 'en' || v === 'br' ? v : 'es');

const entero = (v: unknown, min: number, max: number, def: number): number => {
  const n = parseInt(String(v ?? ''), 10);
  return Number.isInteger(n) && n >= min && n <= max ? n : def;
};

/**
 * GET /api/search?q=&lang=&page=&pn=&pr=&limit= — buscador global (empresas/productos, noticias,
 * revistas, guía). Cada sección pagina por su cuenta: page=empresas, pn=noticias, pr=revistas.
 */
export const buscar = async (req: Request, res: Response) => {
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  const lang = parseLang(req.query.lang);
  const page = entero(req.query.page, 1, 100000, 1);
  const pn = entero(req.query.pn, 1, 100000, 1);
  const pr = entero(req.query.pr, 1, 100000, 1);
  const limit = entero(req.query.limit, 1, 48, 12);

  const data = await buscarGlobal(q, lang, { page, pn, pr, limit });
  res.set('Cache-Control', 'no-store').json(successResponse(data));
};
