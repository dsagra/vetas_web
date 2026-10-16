import type { APIRoute } from 'astro';
import { MAGAZINE_BASE, type Lang } from '../../lib/i18n';

// Valores que maga.cgi aceptaba en el parámetro f (columna donde sumaba la vista)
const FUENTES: Record<string, string> = { FACEBOOK: 'facebook', NEWS: 'newsletter', NEWSCLIENTE: 'cliente' };

/**
 * Destino de maga.cgi?revista=529&pag=12&i=es&f=NEWS&orden=123 (Apache lo reescribe acá).
 * Redirige 301 al lector nuevo conservando la página y el origen (f, orden) para las estadísticas.
 */
export const GET: APIRoute = ({ url, redirect }) => {
  const q = url.searchParams;
  const i = q.get('i');
  const lang: Lang = i === 'en' || i === 'br' ? i : 'es';
  const id = q.get('revista');
  if (!id || !/^\d{1,5}$/.test(id)) return redirect('/', 302);

  const params = new URLSearchParams();
  const pag = parseInt(q.get('pag') ?? '', 10);
  if (Number.isInteger(pag) && pag > 1) params.set('p', String(pag));
  const f = FUENTES[(q.get('f') ?? '').toUpperCase()];
  if (f) params.set('f', f);
  const orden = q.get('orden');
  if (orden && /^\d{1,10}$/.test(orden) && orden !== '0') params.set('orden', orden);
  const qs = params.toString();
  return redirect(`${MAGAZINE_BASE[lang]}/${id}${qs ? `?${qs}` : ''}`, 301);
};
