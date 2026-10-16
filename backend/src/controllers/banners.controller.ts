import { Request, Response } from 'express';
import { elegirBanner, elegirBanners } from '../services/banners.service';
import { Lang, PosicionBanner } from '../types/banners.types';
import { clientIp } from '../utils/request';
import { ContextoVisita } from '../services/empresas-conteo.service';
import { successResponse } from '../utils/response.utils';

const parseLang = (v: unknown): Lang => (v === 'en' || v === 'br' ? v : 'es');
const parsePosicion = (v: unknown): PosicionBanner => (v === 'hero' ? 'hero' : 'cuerpo');

const contexto = (req: Request, idioma: Lang): ContextoVisita => ({
  ip: clientIp(req),
  userAgent: String(req.headers['user-agent'] ?? ''),
  idioma,
  host: String(req.headers.host ?? ''),
});

/** GET /api/banners?posicion=hero|cuerpo&ancho=&lang=es|en|br — elige el próximo banner a mostrar */
export const elegir = async (req: Request, res: Response) => {
  const posicion = parsePosicion(req.query.posicion);
  const lang = parseLang(req.query.lang);
  const ancho = parseInt(String(req.query.ancho ?? ''), 10);
  if (!Number.isInteger(ancho) || ancho <= 0 || ancho > 4000) {
    return res.set('Cache-Control', 'no-store').json(successResponse(null));
  }

  const data = await elegirBanner(posicion, ancho, lang, contexto(req, lang));
  res.set('Cache-Control', 'no-store').json(successResponse(data));
};

const MAX_LOTE = 20;

/**
 * POST /api/banners/batch { lang, items: [{ posicion, ancho }] } — elige varios banners en una sola
 * ida y vuelta (la home pide 10 de una: 1 hero + 9 de cuerpo). Ver banners.service#elegirBanners.
 */
export const elegirLote = async (req: Request, res: Response) => {
  const lang = parseLang(req.body?.lang);
  const itemsRaw = Array.isArray(req.body?.items) ? req.body.items : [];
  const items = itemsRaw
    .map((it: unknown) => {
      const obj = it as { posicion?: unknown; ancho?: unknown };
      return { posicion: parsePosicion(obj?.posicion), ancho: parseInt(String(obj?.ancho ?? ''), 10) };
    })
    .filter((it: { ancho: number }) => Number.isInteger(it.ancho) && it.ancho > 0 && it.ancho <= 4000)
    .slice(0, MAX_LOTE);

  if (items.length === 0) {
    return res.set('Cache-Control', 'no-store').json(successResponse([]));
  }

  const data = await elegirBanners(items, lang, contexto(req, lang));
  res.set('Cache-Control', 'no-store').json(successResponse(data));
};
