import type { APIRoute } from 'astro';
import { NEWS_BASE, type Lang } from '../../lib/i18n';

/**
 * Destino de listadonoticias.cgi?id=OFFSET&i=es (9 noticias por página).
 * Convierte el offset en número de página.
 */
export const GET: APIRoute = ({ url, redirect }) => {
  const q = url.searchParams;
  const i = q.get('i');
  const lang: Lang = i === 'en' || i === 'br' ? i : 'es';
  const offset = parseInt(q.get('id') ?? '0', 10);
  const page = Number.isInteger(offset) && offset > 0 ? Math.floor(offset / 9) + 1 : 1;
  return redirect(page > 1 ? `${NEWS_BASE[lang]}?page=${page}` : NEWS_BASE[lang], 301);
};
