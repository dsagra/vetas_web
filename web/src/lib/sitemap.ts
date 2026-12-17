/**
 * Sitemap de vetas.com, generado en el momento a partir de la API (noticias, ediciones de la revista)
 * más las páginas que todavía son CGI. Cada idioma es una URL propia, enlazada con las otras por hreflang.
 */
import { getEmpresas, getGuiaArbol, getNoticias, getRevistas, type NoticiaResumen } from './api';
import { COMPANY_BASE, FAIRS_BASE, GUIA_BASE, MEDIAKIT_BASE, HOME_BASE, MAGAZINE_BASE, NEWS_BASE, REVISTAS_ANTERIORES_BASE, type Lang } from './i18n';
import { guiaCategoriaUrl, noticiaUrl, slugify } from './urls';

const SITE = 'https://www.vetas.com';
const LANGS: Lang[] = ['es', 'en', 'br'];
const HREFLANG: Record<Lang, string> = { es: 'es', en: 'en', br: 'pt-BR' };
const TTL_MS = 30 * 60_000;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

interface Grupo {
  urls: Record<Lang, string>;
  lastmod?: string | null;
}

/** Una <url> por idioma, todas con la lista completa de alternativas (hreflang tiene que ser recíproco). */
function bloque(g: Grupo): string {
  const alternativas =
    LANGS.map((l) => `    <xhtml:link rel="alternate" hreflang="${HREFLANG[l]}" href="${esc(g.urls[l])}"/>`).join('\n') +
    `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${esc(g.urls.es)}"/>`;
  return LANGS.map(
    (l) =>
      `  <url>\n    <loc>${esc(g.urls[l])}</loc>\n${g.lastmod ? `    <lastmod>${g.lastmod}</lastmod>\n` : ''}${alternativas}\n  </url>`
  ).join('\n');
}

const porIdioma = (fn: (l: Lang) => string): Record<Lang, string> => ({ es: fn('es'), en: fn('en'), br: fn('br') });

/** Todas las noticias publicadas de un idioma (la API entrega hasta 50 por pedido). */
async function todasLasNoticias(lang: Lang): Promise<NoticiaResumen[]> {
  const out: NoticiaResumen[] = [];
  for (let page = 1; page <= 400; page++) {
    const data = await getNoticias(lang, page, 50);
    if (!data) throw new Error(`Sin datos de noticias (${lang}, página ${page})`);
    out.push(...data.items);
    if (page >= data.pagination.totalPages) break;
  }
  return out;
}

async function construir(): Promise<string> {
  const [es, en, br] = await Promise.all(LANGS.map(todasLasNoticias));
  const titulosEn = new Map(en.map((n) => [n.id, n.titulo]));
  const titulosBr = new Map(br.map((n) => [n.id, n.titulo]));

  // Las ediciones de la revista son opcionales: si la API todavía no tiene ese listado, el resto se genera igual
  let revistas: { id: number }[] = [];
  try {
    revistas = (await getRevistas('es')) ?? [];
  } catch (err) {
    console.error('sitemap: no se pudo leer el listado de revistas:', err);
  }

  // Las empresas también son opcionales por el mismo motivo
  let empresas: { id: number; nombre: string }[] = [];
  try {
    empresas = (await getEmpresas()) ?? [];
  } catch (err) {
    console.error('sitemap: no se pudo leer el listado de empresas:', err);
  }

  const hoy = new Date().toISOString().slice(0, 10);
  const ultimaNoticia = es.reduce((max, n) => (n.fecha && n.fecha > max ? n.fecha : max), '');
  const grupos: Grupo[] = [];

  // Home y "ediciones anteriores" ya están migradas; el resto sigue en CGI
  grupos.push({ urls: porIdioma((l) => SITE + HOME_BASE[l]) });
  grupos.push({ urls: porIdioma((l) => SITE + REVISTAS_ANTERIORES_BASE[l]) });
  for (const pagina of ['contacto', 'quienes-somos']) {
    grupos.push({ urls: porIdioma((l) => `${SITE}/${pagina}.cgi?i=${l}`) });
  }

  grupos.push({ urls: porIdioma((l) => SITE + MEDIAKIT_BASE[l]) });

  // La guía es opcional por el mismo motivo: si la API todavía no responde, el resto se genera igual.
  // El nombre de cada categoría (y por lo tanto su slug) cambia por idioma, así que se piden los 3 árboles
  // para armar la URL canónica de una y no depender de un redirect 301 desde un slug en español.
  let nombresGuia: Record<Lang, Map<number, string>> = { es: new Map(), en: new Map(), br: new Map() };
  let subcatsEs: { id: number }[] = [];
  try {
    const [arbolEs, arbolEn, arbolBr] = await Promise.all(LANGS.map((l) => getGuiaArbol(l)));
    const aMapa = (familias: Awaited<ReturnType<typeof getGuiaArbol>>) => {
      const mapa = new Map<number, string>();
      for (const f of familias ?? []) for (const s of f.subcategorias ?? []) mapa.set(s.id, s.nombre);
      return mapa;
    };
    nombresGuia = { es: aMapa(arbolEs), en: aMapa(arbolEn), br: aMapa(arbolBr) };
    subcatsEs = [...nombresGuia.es.keys()].map((id) => ({ id }));
  } catch (err) {
    console.error('sitemap: no se pudo leer el árbol de la guía:', err);
  }

  // Secciones migradas
  grupos.push({ urls: porIdioma((l) => SITE + NEWS_BASE[l]), lastmod: ultimaNoticia || undefined });
  grupos.push({ urls: porIdioma((l) => SITE + FAIRS_BASE[l]), lastmod: hoy });
  for (const r of revistas) grupos.push({ urls: porIdioma((l) => `${SITE}${MAGAZINE_BASE[l]}/${r.id}`) });
  grupos.push({ urls: porIdioma((l) => SITE + GUIA_BASE[l]) });
  for (const { id } of subcatsEs) {
    grupos.push({
      urls: porIdioma((l) => SITE + guiaCategoriaUrl(l, id, nombresGuia[l].get(id) ?? nombresGuia.es.get(id) ?? '')),
    });
  }

  // Una página por empresa activa
  for (const e of empresas) {
    const slug = slugify(e.nombre);
    grupos.push({ urls: porIdioma((l) => `${SITE}${COMPANY_BASE[l]}/${e.id}${slug ? `-${slug}` : ''}`) });
  }

  // Una entrada por noticia, con el slug de cada idioma
  for (const n of es) {
    grupos.push({
      urls: {
        es: SITE + noticiaUrl('es', n.id, n.titulo),
        en: SITE + noticiaUrl('en', n.id, titulosEn.get(n.id) ?? n.titulo),
        br: SITE + noticiaUrl('br', n.id, titulosBr.get(n.id) ?? n.titulo),
      },
      lastmod: n.fecha,
    });
  }

  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' +
    grupos.map(bloque).join('\n') +
    '\n</urlset>\n'
  );
}

let cache: { xml: string; at: number } | null = null;
let enCurso: Promise<string> | null = null;

/** XML del sitemap. Se guarda 30 minutos; si la API falla, se sigue entregando la última versión buena. */
export async function getSitemapXml(): Promise<string> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.xml;
  enCurso ??= construir()
    .then((xml) => {
      cache = { xml, at: Date.now() };
      return xml;
    })
    .finally(() => {
      enCurso = null;
    });
  try {
    return await enCurso;
  } catch (err) {
    if (cache) return cache.xml;
    throw err;
  }
}
