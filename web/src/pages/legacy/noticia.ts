import type { APIRoute } from 'astro';
import { NEWS_BASE, type Lang } from '../../lib/i18n';

/**
 * Destino de noticias.cgi?noticia=ID&i=es (Apache lo reescribe acá).
 * Redirige 301 a la URL nueva y conserva los marcadores de origen
 * (NEWS, FACE, o, s) que el contador de visitas usa.
 */
export const GET: APIRoute = ({ url, redirect }) => {
  const q = url.searchParams;
  const i = q.get('i');
  const lang: Lang = i === 'en' || i === 'br' ? i : 'es';
  const id = q.get('noticia');
  if (!id || !/^\d{1,9}$/.test(id)) return redirect(NEWS_BASE[lang], 301);

  const keep = new URLSearchParams();
  for (const k of ['NEWS', 'FACE', 'o', 's']) if (q.get(k) === '1') keep.set(k, '1');
  const qs = keep.toString();
  return redirect(`${NEWS_BASE[lang]}/${id}${qs ? `?${qs}` : ''}`, 301);
};
