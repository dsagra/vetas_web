import { Request, Response } from 'express';
import * as ferias from '../services/ferias.service';
import { successResponse } from '../utils/response.utils';

const parseIntParam = (v: unknown, def: number, min: number, max: number): number => {
  const n = parseInt(String(v ?? ''), 10);
  return Number.isNaN(n) ? def : Math.min(Math.max(n, min), max);
};

export const list = async (req: Request, res: Response) => {
  const page = parseIntParam(req.query.page, 1, 1, 100000);
  const limit = parseIntParam(req.query.limit, 12, 1, 50);
  // Las tablas son latin1: se descartan caracteres que no existen ahí (emojis, U+FFFD de una URL mal codificada)
  // y los de control, que hacían fallar la comparación en MySQL.
  const q = String(req.query.q ?? '')
    .replace(/[^\u0020-\u007E\u00A0-\u00FF]/g, '')
    .trim()
    .slice(0, 60);
  const data = await ferias.listarFerias(page, limit, q);
  res.set('Cache-Control', q ? 'no-store' : 'public, max-age=300, stale-while-revalidate=600').json(successResponse(data));
};
