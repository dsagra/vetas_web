import { Request, Response } from 'express';
import { Lang, FuenteVisita, ModuloOrigen } from '../types/noticias.types';
import * as noticias from '../services/noticias.service';
import { errorResponse, successResponse } from '../utils/response.utils';

const LANGS: Lang[] = ['es', 'en', 'br'];
const FUENTES: FuenteVisita[] = ['web', 'newsletter', 'facebook', 'otra', 'search'];
const MODULOS: ModuloOrigen[] = ['tema', 'popular', 'reciente', 'anterior', 'siguiente'];

const parseLang = (v: unknown): Lang => (LANGS.includes(v as Lang) ? (v as Lang) : 'es');

const parseIntParam = (v: unknown, def: number, min: number, max: number): number => {
  const n = parseInt(String(v ?? ''), 10);
  if (Number.isNaN(n)) return def;
  return Math.min(Math.max(n, min), max);
};

const publicCache = (res: Response) =>
  res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');

export const list = async (req: Request, res: Response) => {
  const lang = parseLang(req.query.lang);
  const page = parseIntParam(req.query.page, 1, 1, 100000);
  const limit = parseIntParam(req.query.limit, 9, 1, 50);
  const data = await noticias.listarNoticias(lang, page, limit);
  publicCache(res).json(successResponse(data));
};

export const detail = async (req: Request, res: Response) => {
  const id = parseInt(String(req.params.id), 10);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json(errorResponse('ID inválido'));
  }
  const data = await noticias.obtenerNoticia(id, parseLang(req.query.lang));
  if (!data) return res.status(404).json(errorResponse('Noticia no encontrada'));
  publicCache(res).json(successResponse(data));
};

export const registerView = async (req: Request, res: Response) => {
  const id = parseInt(String(req.params.id), 10);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json(errorResponse('ID inválido'));
  }
  const raw = req.body?.fuente;
  const fuente: FuenteVisita = FUENTES.includes(raw) ? raw : 'web';

  // Si la visita viene de un módulo de recomendación, se guarda de cuál (y desde qué nota)
  const desde = parseInt(String(req.body?.origen ?? ''), 10);
  const modulo = req.body?.modulo;
  const origen =
    Number.isInteger(desde) && desde > 0 && desde !== id && MODULOS.includes(modulo)
      ? { desde, modulo: modulo as ModuloOrigen, lang: parseLang(req.body?.lang) }
      : undefined;

  const { existe, clic } = await noticias.registrarVisita(id, fuente, origen);
  if (!existe) return res.status(404).json(errorResponse('Noticia no encontrada'));
  // Permite comprobar desde afuera (curl) si el detalle por módulo se guardó
  res.set('Cache-Control', 'no-store').set('X-Clic-Relacionada', clic).status(204).end();
};
