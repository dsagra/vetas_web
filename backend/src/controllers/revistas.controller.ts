import { Request, Response } from 'express';
import * as revistas from '../services/revistas.service';
import config from '../config/config';
import { Lang, Variante } from '../types/revistas.types';
import { errorResponse, successResponse } from '../utils/response.utils';

const entero = (v: unknown, min: number, max: number): number | null => {
  const n = parseInt(String(v ?? ''), 10);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};

const parseLang = (v: unknown): Lang => (v === 'en' || v === 'br' ? v : 'es');

/** GET /api/revistas — todas las ediciones */
export const listado = async (req: Request, res: Response) => {
  const data = await revistas.listarRevistas(parseLang(req.query.lang));
  res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=600').json(successResponse(data));
};

/** GET /api/revistas/anteriores?lang=&page=&anio=&desde=&hasta=&buscar= — ediciones anteriores, con filtros */
export const anteriores = async (req: Request, res: Response) => {
  const page = entero(req.query.page, 1, 100000) ?? 1;
  const filtros = {
    anio: entero(req.query.anio, 1900, 2200) ?? undefined,
    desde: entero(req.query.desde, 1, 99999) ?? undefined,
    hasta: entero(req.query.hasta, 1, 99999) ?? undefined,
    buscar: typeof req.query.buscar === 'string' ? req.query.buscar.trim().slice(0, 100) || undefined : undefined,
  };
  const data = await revistas.listarEdicionesAnteriores(parseLang(req.query.lang), page, 20, filtros);
  res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=600').json(successResponse(data));
};

export const detalle = async (req: Request, res: Response) => {
  const id = entero(req.params.id, 1, 99999);
  // Un número fuera de rango es simplemente una revista que no existe
  if (id === null) return res.status(404).json(errorResponse('Revista no encontrada'));
  const revista = await revistas.obtenerRevista(id, parseLang(req.query.lang));
  if (!revista) return res.status(404).json(errorResponse('Revista no encontrada'));
  res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=600').json(successResponse(revista));
};

/** Imagen optimizada de una página: /api/revistas/529/paginas/12/medium.webp */
export const imagen = async (req: Request, res: Response) => {
  const id = entero(req.params.id, 1, 99999);
  const n = entero(req.params.n, 1, 500);
  const m = /^(thumb|medium|large)\.webp$/.exec(String(req.params.archivo));
  if (id === null || n === null || !m) return res.status(404).end();
  try {
    const archivo = await revistas.imagenPagina(id, n, m[1] as Variante);
    res.set({ 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=604800, stale-while-revalidate=86400' });
    res.sendFile(archivo);
  } catch (error) {
    // Sin sharp no se pueden optimizar: se entrega la imagen original (más pesada, pero la revista se puede leer)
    if (error instanceof revistas.SharpNoDisponible) {
      return res.redirect(302, `${config.media.baseUrl}/revista/${id}/${n}g.jpg`);
    }
    // La página no existe o la imagen original no está disponible
    res.status(404).end();
  }
};

const FUENTES: revistas.FuenteVista[] = ['web', 'facebook', 'newsletter', 'cliente'];

/** POST /api/revistas/:id/paginas/:n/vista  { fuente?, orden? } */
export const vista = async (req: Request, res: Response) => {
  const id = entero(req.params.id, 1, 99999);
  const n = entero(req.params.n, 1, 500);
  if (id === null || n === null) return res.status(400).json(errorResponse('Parámetros inválidos'));
  const raw = req.body?.fuente;
  const fuente: revistas.FuenteVista = FUENTES.includes(raw) ? raw : 'web';
  const orden = entero(req.body?.orden, 1, 2_000_000_000);
  await revistas.registrarVista(id, n, fuente, orden);
  res.set('Cache-Control', 'no-store').status(204).end();
};
