import { Request, Response } from 'express';
import * as guia from '../services/guia.service';
import { Lang } from '../types/guia.types';
import { errorResponse, successResponse } from '../utils/response.utils';

const parseLang = (v: unknown): Lang => (v === 'en' || v === 'br' ? v : 'es');

const entero = (v: unknown, min: number, max: number): number | undefined => {
  const n = parseInt(String(v ?? ''), 10);
  return Number.isInteger(n) && n >= min && n <= max ? n : undefined;
};

/** GET /api/guia/categorias?lang= — árbol de familias y subcategorías */
export const arbol = async (req: Request, res: Response) => {
  const data = await guia.listarArbol(parseLang(req.query.lang));
  res.set('Cache-Control', 'public, max-age=900, stale-while-revalidate=1800').json(successResponse(data));
};

/** GET /api/guia/categorias/:id?lang=&producto=&pais=&page=&limit= — resultados de una categoría */
export const resultados = async (req: Request, res: Response) => {
  const id = entero(req.params.id, 1, 999999);
  if (id === undefined) return res.status(404).json(errorResponse('Categoría no encontrada'));

  const lang = parseLang(req.query.lang);
  const page = entero(req.query.page, 1, 100000) ?? 1;
  const limit = entero(req.query.limit, 1, 48) ?? 12;
  const productoId = entero(req.query.producto, 1, 999999);
  const pais = typeof req.query.pais === 'string' ? req.query.pais : undefined;

  const data = await guia.listarResultados(id, lang, { productoId, pais, page, limit });
  if (!data) return res.status(404).json(errorResponse('Categoría no encontrada'));
  res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=900').json(successResponse(data));
};

/** GET /api/guia/buscar?q=&lang=&pais=&page=&limit= — buscador de empresas y productos de la guía */
export const buscar = async (req: Request, res: Response) => {
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  const lang = parseLang(req.query.lang);
  const page = entero(req.query.page, 1, 100000) ?? 1;
  const limit = entero(req.query.limit, 1, 48) ?? 12;
  const pais = typeof req.query.pais === 'string' ? req.query.pais : undefined;

  const data = await guia.buscarEmpresas(q, lang, { pais, page, limit });
  res.set('Cache-Control', 'no-store').json(successResponse(data));
};
