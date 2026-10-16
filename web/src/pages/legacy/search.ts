import type { APIRoute } from 'astro';
import { SEARCH_BASE, type Lang } from '../../lib/i18n';

/** Destino de search.cgi?producto=X&i=es (Apache lo reescribe acá). "producto" pasa a ser "q". */
export const GET: APIRoute = ({ url, redirect }) => {
  const q = url.searchParams;
  const i = q.get('i');
  const lang: Lang = i === 'en' || i === 'br' ? i : 'es';
  const texto = (q.get('producto') ?? '').trim();
  const destino = texto ? `${SEARCH_BASE[lang]}?q=${encodeURIComponent(texto)}` : SEARCH_BASE[lang];
  return redirect(destino, 301);
};
