import type { APIRoute } from 'astro';
import { CONTACT_BASE, type Lang } from '../../lib/i18n';

/** Destino de contacto.cgi?i=es (Apache lo reescribe acá). */
export const GET: APIRoute = ({ url, redirect }) => {
  const i = url.searchParams.get('i');
  const lang: Lang = i === 'en' || i === 'br' ? i : 'es';
  return redirect(CONTACT_BASE[lang], 301);
};
