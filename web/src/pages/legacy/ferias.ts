import type { APIRoute } from 'astro';
import { FAIRS_BASE, type Lang } from '../../lib/i18n';

const PAGE_SIZE = 12;

/**
 * Destino de ferias.cgi?id=OFFSET&i=es&buscar=texto (Apache lo reescribe acá).
 * El CGI paginaba de a 9; se convierte el offset al número de página de la versión nueva.
 */
export const GET: APIRoute = ({ url, redirect }) => {
  const q = url.searchParams;
  const i = q.get('i');
  const lang: Lang = i === 'en' || i === 'br' ? i : 'es';
  const offset = parseInt(q.get('id') ?? '0', 10);
  const buscar = (q.get('buscar') ?? '').trim().slice(0, 60);

  const params = new URLSearchParams();
  if (buscar) params.set('q', buscar);
  const page = Number.isInteger(offset) && offset > 0 ? Math.floor(offset / PAGE_SIZE) + 1 : 1;
  if (page > 1) params.set('page', String(page));
  const qs = params.toString();
  return redirect(qs ? `${FAIRS_BASE[lang]}?${qs}` : FAIRS_BASE[lang], 301);
};
