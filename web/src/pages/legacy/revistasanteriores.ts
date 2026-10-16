import type { APIRoute } from 'astro';
import { REVISTAS_ANTERIORES_BASE, type Lang } from '../../lib/i18n';

/** Destino de revistasanteriores.cgi?i=es&anio=&desde=&hasta=&buscar=&p= (Apache lo reescribe acá). */
export const GET: APIRoute = ({ url, redirect }) => {
  const q = url.searchParams;
  const i = q.get('i');
  const lang: Lang = i === 'en' || i === 'br' ? i : 'es';

  const params = new URLSearchParams();
  for (const campo of ['anio', 'desde', 'hasta', 'buscar']) {
    const valor = q.get(campo);
    if (valor) params.set(campo, valor);
  }
  const pagina = q.get('p');
  if (pagina && pagina !== '1') params.set('page', pagina);

  const qs = params.toString();
  return redirect(qs ? `${REVISTAS_ANTERIORES_BASE[lang]}?${qs}` : REVISTAS_ANTERIORES_BASE[lang], 301);
};
