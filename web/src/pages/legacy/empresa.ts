import type { APIRoute } from 'astro';
import { COMPANY_BASE, type Lang } from '../../lib/i18n';
import { getEmpresa } from '../../lib/api';
import { empresaUrl } from '../../lib/pages';

// Parámetros de empresa.cgi que se conservan: el origen del enlace (c, p, inf, email, emailemp), la vista
// previa (v) y el modo sin menú (nomenu), más los utm_* que lee Google Analytics.
const CONSERVAR = ['c', 'p', 'inf', 'email', 'emailemp', 'v', 'nomenu'];

/**
 * Destino de empresa.cgi?cliente=ID&i=es&c=REVISTA_CLICKS&... (Apache lo reescribe acá).
 * Redirige a la página nueva de la empresa sin perder de dónde vino la visita: ahí se cuenta.
 * empresa.cgi?web=1&sitio=X&cliente=ID era el enlace que contaba el clic al sitio del cliente: ahora va por la API,
 * que toma el sitio de la base (el parámetro `sitio` se ignora, así no se puede usar para redirigir a cualquier lado).
 */
export const GET: APIRoute = async ({ url, redirect }) => {
  const q = url.searchParams;
  const i = q.get('i');
  const lang: Lang = i === 'en' || i === 'br' ? i : 'es';
  const idRaw = q.get('cliente');
  if (!idRaw || !/^\d{1,9}$/.test(idRaw)) return redirect('/', 302);
  const id = Number(idRaw);

  if (q.get('web') === '1') return redirect(`/api/empresas/${id}/ir/web?i=${lang}`, 302);

  const params = new URLSearchParams();
  for (const k of CONSERVAR) if (q.get(k)) params.set(k, q.get(k) as string);
  for (const [k, v] of q.entries()) if (k.startsWith('utm_')) params.set(k, v);
  const qs = params.toString();

  // Con el nombre en la URL se evita un segundo salto; si la API no responde, la página nueva completa el nombre
  let destino = `${COMPANY_BASE[lang]}/${id}`;
  try {
    const empresa = await getEmpresa(id, lang);
    if (empresa) destino = empresaUrl(lang, empresa.id, empresa.nombre);
  } catch {
    /* se sigue con la URL sin nombre */
  }
  return redirect(`${destino}${qs ? `?${qs}` : ''}`, 301);
};
