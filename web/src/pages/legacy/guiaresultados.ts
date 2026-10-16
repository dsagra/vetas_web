import type { APIRoute } from 'astro';
import { GUIA_BASE, type Lang } from '../../lib/i18n';
import { getGuiaArbol, getGuiaResultados } from '../../lib/api';
import { guiaCategoriaUrl } from '../../lib/urls';

/**
 * Destino de guiaresultados.cgi?COD=06.1&r=NOMBRE&i=es&producto=NOMBRE (Apache lo reescribe acá).
 * El `r` del enlace viejo no es confiable (nunca se validaba ni se sanitizaba), así que se ignora: la
 * categoría se resuelve de nuevo por su código, buscándola en el árbol real.
 */
export const GET: APIRoute = async ({ url, redirect }) => {
  const q = url.searchParams;
  const i = q.get('i');
  const lang: Lang = i === 'en' || i === 'br' ? i : 'es';
  const cod = (q.get('COD') ?? '').trim();
  const productoNombre = (q.get('producto') ?? '').trim();

  // "01." (familia) -> "01.000"; "06.1" (subcategoría) -> "06.100"
  if (!/^\d{2}\.\d*$/.test(cod)) return redirect(GUIA_BASE[lang], 302);
  const codigoRaw = /^\d{2}\.$/.test(cod) ? `${cod}000` : `${cod}00`;

  try {
    const familias = await getGuiaArbol(lang);
    let categoria: { id: number; nombre: string } | undefined;
    for (const f of familias ?? []) {
      if (f.codigo === codigoRaw) {
        categoria = f;
        break;
      }
      const sub = f.subcategorias?.find((s) => s.codigo === codigoRaw);
      if (sub) {
        categoria = sub;
        break;
      }
    }
    if (!categoria) return redirect(GUIA_BASE[lang], 302);

    const destino = guiaCategoriaUrl(lang, categoria.id, categoria.nombre);
    if (!productoNombre) return redirect(destino, 301);

    // Buscar el producto puntual por su nombre dentro de esta categoría, para armar ?producto=ID
    const resultados = await getGuiaResultados(categoria.id, lang, { limit: 1 });
    const producto = resultados?.productos.find((p) => p.nombre.toLowerCase() === productoNombre.toLowerCase());
    return redirect(producto ? `${destino}?producto=${producto.id}` : destino, 301);
  } catch (err) {
    console.error('legacy/guiaresultados falló:', err);
    return redirect(GUIA_BASE[lang], 302);
  }
};
