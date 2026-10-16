import type { APIRoute } from 'astro';
import { GUIA_BASE, type Lang } from '../../lib/i18n';

/** Destino de guia.cgi?i=es (Apache lo reescribe acá). */
export const GET: APIRoute = ({ url, redirect }) => {
  const i = url.searchParams.get('i');
  const lang: Lang = i === 'en' || i === 'br' ? i : 'es';
  return redirect(GUIA_BASE[lang], 301);
};
