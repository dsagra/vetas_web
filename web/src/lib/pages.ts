import type { AstroGlobal } from 'astro';
import {
  getNoticias,
  getNoticia,
  getFerias,
  getRevista,
  getEmpresa,
  getGuiaArbol,
  getGuiaResultados,
  buscarEnGuia,
  buscarGlobal,
  getHome,
  getEdicionesAnteriores,
  type EmpresaPerfil,
  type Feria,
  type Noticia,
  type NoticiaResumen,
  type Pagination,
  type Revista,
  type RubroArbol,
  type ResultadosGuia,
  type EmpresaGuia,
  type FiltroPais,
  type ResultadoBusquedaGlobal,
  type HomeData,
  type ResultadoEdicionesAnteriores,
  type FiltrosEdiciones,
} from './api';
import { NEWS_BASE, FAIRS_BASE, COMPANY_BASE, type Lang } from './i18n';
import { noticiaUrl, guiaCategoriaUrl, parseId, slugify } from './urls';

const CACHE_OK = 'public, max-age=60, s-maxage=60, stale-while-revalidate=300';

/**
 * Reintenta una vez y, si igual falla, sirve la última versión buena que haya para esa clave (o null si
 * nunca hubo una) en vez de tirar el error. Mismo criterio en toda la web: "nunca mostrar el error" en
 * la práctica es "mostrar lo último que sí funcionó" mientras el proceso esté vivo — solo se ve el error
 * si el proceso recién arrancó y ni la primera visita logró cargar esa clave.
 */
async function conRespaldo<T>(cache: Map<string, T>, key: string, cargar: () => Promise<T | null>): Promise<T | null> {
  for (let intento = 0; intento < 2; intento++) {
    try {
      const res = await cargar();
      if (res !== null) {
        cache.set(key, res);
        return res;
      }
    } catch (err) {
      console.error(`conRespaldo("${key}") falló (intento ${intento + 1}/2):`, err);
    }
  }
  return cache.get(key) ?? null;
}

export type IndexResult =
  | { status: 'ok'; items: NoticiaResumen[]; pagination: Pagination }
  | { status: 'error' };

// Mismo criterio que loadHome: reintenta una vez y, si igual falla, sirve la última versión de esa
// página que cargó bien en vez del cartel de error. Clave por lang+page porque el contenido cambia.
const ultimoIndexOk = new Map<string, { items: NoticiaResumen[]; pagination: Pagination }>();

export async function loadIndex(Astro: AstroGlobal, lang: Lang): Promise<IndexResult | Response> {
  const raw = parseInt(Astro.url.searchParams.get('page') ?? '1', 10);
  const page = Number.isInteger(raw) && raw > 0 ? raw : 1;
  const key = `${lang}:${page}`;

  let data: { items: NoticiaResumen[]; pagination: Pagination } | null = null;
  for (let intento = 0; intento < 2 && !data; intento++) {
    try {
      const res = await getNoticias(lang, page, 9);
      if (!res) throw new Error('sin datos');
      data = res;
    } catch (err) {
      console.error(`loadIndex falló (intento ${intento + 1}/2):`, err);
    }
  }

  if (data) {
    ultimoIndexOk.set(key, data);
  } else {
    const stale = ultimoIndexOk.get(key);
    if (stale) {
      console.error('loadIndex: sirviendo la última versión que cargó bien, tras 2 intentos fallidos');
      Astro.response.headers.set('Cache-Control', 'no-store');
      return { status: 'ok', ...stale };
    }
    Astro.response.status = 503;
    Astro.response.headers.set('Cache-Control', 'no-store');
    return { status: 'error' };
  }

  // Página fuera de rango: volver a la última existente
  if (page > data.pagination.totalPages && data.pagination.totalPages > 0) {
    const last = data.pagination.totalPages;
    return Astro.redirect(last === 1 ? NEWS_BASE[lang] : `${NEWS_BASE[lang]}?page=${last}`, 302);
  }
  Astro.response.headers.set('Cache-Control', CACHE_OK);
  return { status: 'ok', ...data };
}

export type ArticleResult =
  | { status: 'ok'; noticia: Noticia }
  | { status: 'notfound' }
  | { status: 'error' };

// Mismo criterio que loadHome/loadIndex: reintenta una vez y, si igual falla, sirve la última versión
// de esa nota que cargó bien en vez del cartel de error.
const ultimoArticleOk = new Map<string, Noticia>();

export async function loadArticle(Astro: AstroGlobal, lang: Lang): Promise<ArticleResult | Response> {
  const param = Astro.params.slug;
  const id = parseId(param);
  if (id === null) {
    Astro.response.status = 404;
    return { status: 'notfound' };
  }
  const key = `${lang}:${id}`;

  let noticia: Noticia | null = null;
  let noEncontrada = false;
  for (let intento = 0; intento < 2 && !noticia && !noEncontrada; intento++) {
    try {
      const res = await getNoticia(id, lang);
      if (!res) {
        noEncontrada = true; // 404 real de la API, no una falla transitoria: no tiene sentido reintentar
      } else {
        noticia = res;
      }
    } catch (err) {
      console.error(`loadArticle falló (intento ${intento + 1}/2):`, err);
    }
  }

  if (noEncontrada) {
    Astro.response.status = 404;
    Astro.response.headers.set('Cache-Control', 'public, max-age=30');
    return { status: 'notfound' };
  }

  if (!noticia) {
    const stale = ultimoArticleOk.get(key);
    if (stale) {
      console.error('loadArticle: sirviendo la última versión que cargó bien, tras 2 intentos fallidos');
      Astro.response.headers.set('Cache-Control', 'no-store');
      return { status: 'ok', noticia: stale };
    }
    Astro.response.status = 503;
    Astro.response.headers.set('Cache-Control', 'no-store');
    return { status: 'error' };
  }

  ultimoArticleOk.set(key, noticia);

  // URL canónica con slug del título
  const canonical = noticiaUrl(lang, noticia.id, noticia.titulo);
  if (Astro.url.pathname !== canonical) {
    return Astro.redirect(canonical + Astro.url.search, 301);
  }
  Astro.response.headers.set('Cache-Control', CACHE_OK);
  return { status: 'ok', noticia };
}

export type FairsResult =
  | { status: 'ok'; items: Feria[]; pagination: Pagination; q: string }
  | { status: 'error'; q: string };

export async function loadFairs(Astro: AstroGlobal, lang: Lang): Promise<FairsResult | Response> {
  const raw = parseInt(Astro.url.searchParams.get('page') ?? '1', 10);
  const page = Number.isInteger(raw) && raw > 0 ? raw : 1;
  // Mismo criterio que la API: las tablas son latin1, así que se descartan emojis, U+FFFD y controles
  const q = (Astro.url.searchParams.get('q') ?? '')
    .replace(/[^\u0020-\u007E\u00A0-\u00FF]/g, '')
    .trim()
    .slice(0, 60);
  try {
    const data = await getFerias(page, q);
    if (!data) throw new Error('sin datos');
    if (page > data.pagination.totalPages && data.pagination.totalPages > 0) {
      const last = data.pagination.totalPages;
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (last > 1) params.set('page', String(last));
      const qs = params.toString();
      return Astro.redirect(qs ? `${FAIRS_BASE[lang]}?${qs}` : FAIRS_BASE[lang], 302);
    }
    // Las búsquedas no se cachean: dependen de lo que escribió cada persona
    Astro.response.headers.set('Cache-Control', q ? 'no-store' : CACHE_OK);
    return { status: 'ok', ...data, q };
  } catch (err) {
    console.error('loadFairs falló:', err);
    Astro.response.status = 503;
    Astro.response.headers.set('Cache-Control', 'no-store');
    return { status: 'error', q };
  }
}

export type ReaderResult =
  | { status: 'ok'; revista: Revista; pagina: number }
  | { status: 'notfound' }
  | { status: 'error' };

export async function loadReader(Astro: AstroGlobal, lang: Lang): Promise<ReaderResult> {
  const id = parseInt(String(Astro.params.id ?? ''), 10);
  if (!Number.isInteger(id) || id <= 0) {
    Astro.response.status = 404;
    return { status: 'notfound' };
  }
  // Igual que loadHome: un timeout transitorio del backend (ej. el pool de DB momentáneamente ocupado)
  // no debería tirar un 503 directo — se reintenta una vez antes de darse por vencido.
  for (let intento = 0; intento < 2; intento++) {
    try {
      const revista = await getRevista(id, lang);
      if (!revista) {
        Astro.response.status = 404;
        Astro.response.headers.set('Cache-Control', 'public, max-age=30');
        return { status: 'notfound' };
      }
      const raw = parseInt(Astro.url.searchParams.get('p') ?? '1', 10);
      const pagina = Number.isInteger(raw) ? Math.min(Math.max(raw, 1), revista.total) : 1;
      Astro.response.headers.set('Cache-Control', CACHE_OK);
      return { status: 'ok', revista, pagina };
    } catch (err) {
      console.error(`loadReader falló (intento ${intento + 1}/2):`, err);
    }
  }
  Astro.response.status = 503;
  Astro.response.headers.set('Cache-Control', 'no-store');
  return { status: 'error' };
}

export type CompanyResult =
  | { status: 'ok'; empresa: EmpresaPerfil; preview: boolean; nomenu: boolean }
  | { status: 'notfound' }
  | { status: 'error' };

export const empresaUrl = (lang: Lang, id: number, nombre: string) => {
  const slug = slugify(nombre);
  return `${COMPANY_BASE[lang]}/${id}${slug ? `-${slug}` : ''}`;
};

export async function loadCompany(Astro: AstroGlobal, lang: Lang): Promise<CompanyResult | Response> {
  const id = parseId(Astro.params.slug);
  if (id === null) {
    Astro.response.status = 404;
    return { status: 'notfound' };
  }
  const q = Astro.url.searchParams;
  const preview = q.get('preview') === '1' || q.get('v') === '1';
  const nomenu = q.get('nomenu') === '1';
  try {
    const empresa = await getEmpresa(id, lang, preview);
    if (!empresa) {
      Astro.response.status = 404;
      Astro.response.headers.set('Cache-Control', 'public, max-age=30');
      return { status: 'notfound' };
    }
    // URL canónica con el nombre de la empresa (se conservan c, utm_*, p, etc.)
    const canonical = empresaUrl(lang, empresa.id, empresa.nombre);
    if (Astro.url.pathname.replace(/\/$/, '') !== canonical) return Astro.redirect(canonical + Astro.url.search, 301);
    // La ficha cambia poco, pero la visita se cuenta desde el navegador: se puede cachear un rato
    Astro.response.headers.set('Cache-Control', preview ? 'no-store' : CACHE_OK);
    return { status: 'ok', empresa, preview, nomenu };
  } catch (err) {
    console.error('loadCompany falló:', err);
    Astro.response.status = 503;
    Astro.response.headers.set('Cache-Control', 'no-store');
    return { status: 'error' };
  }
}

// ---------------------------------------------------------------- Guía Internacional

export type GuiaArbolResult = { status: 'ok'; familias: RubroArbol[] } | { status: 'error' };

// El árbol de categorías se pide en cada página de la guía y cambia poco: vale la pena cachear la última
// versión buena por idioma, igual que loadHome.
const ultimoGuiaArbolOk = new Map<string, RubroArbol[]>();

export async function loadGuiaArbol(Astro: AstroGlobal, lang: Lang): Promise<GuiaArbolResult> {
  const familias = await conRespaldo(ultimoGuiaArbolOk, lang, () => getGuiaArbol(lang));
  if (familias) {
    Astro.response.headers.set('Cache-Control', CACHE_OK);
    return { status: 'ok', familias };
  }
  Astro.response.status = 503;
  Astro.response.headers.set('Cache-Control', 'no-store');
  return { status: 'error' };
}

export type GuiaCategoriaResult = { status: 'ok'; data: ResultadosGuia } | { status: 'notfound' } | { status: 'error' };

export async function loadGuiaCategoria(Astro: AstroGlobal, lang: Lang): Promise<GuiaCategoriaResult | Response> {
  const id = parseId(Astro.params.slug);
  if (id === null) {
    Astro.response.status = 404;
    return { status: 'notfound' };
  }
  const qs = Astro.url.searchParams;
  const rawPage = parseInt(qs.get('page') ?? '1', 10);
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const productoPedido = /^\d+$/.test(qs.get('producto') ?? '') ? parseInt(qs.get('producto') as string, 10) : undefined;
  let productoId = productoPedido;
  // Las tablas son latin1: se descarta cualquier carácter que no exista ahí
  const pais = (qs.get('pais') ?? '').replace(/[^ -~ -ÿ]/g, '').trim().slice(0, 60) || undefined;

  // Un ?producto= que no figura entre los productos de la categoría se descarta antes de consultar: la lista sale
  // de la vista base (con caché), así un robot que prueba ids al azar no dispara una consulta pesada por cada uno.
  // Si la vista base falla, se sigue como antes y la API decide.
  if (productoId) {
    try {
      const base = await getGuiaResultados(id, lang, { limit: 12 });
      if (base && !base.productos.some((p) => p.id === productoId)) productoId = undefined;
    } catch {
      /* sin la vista base no se puede validar: sigue el flujo normal */
    }
  }

  let data: ResultadosGuia | null = null;
  let noEncontrada = false;
  for (let intento = 0; intento < 2 && !data && !noEncontrada; intento++) {
    try {
      const res = await getGuiaResultados(id, lang, { producto: productoId, pais, page, limit: 12 });
      if (!res) noEncontrada = true; // 404 real de la API: no tiene sentido reintentar
      else data = res;
    } catch (err) {
      console.error(`loadGuiaCategoria falló (intento ${intento + 1}/2):`, err);
    }
  }

  if (noEncontrada) {
    Astro.response.status = 404;
    Astro.response.headers.set('Cache-Control', 'public, max-age=30');
    return { status: 'notfound' };
  }
  if (!data) {
    Astro.response.status = 503;
    Astro.response.headers.set('Cache-Control', 'no-store');
    return { status: 'error' };
  }

  {
    const canonicalPath = guiaCategoriaUrl(lang, data.categoria.id, data.categoria.nombre);
    // Si se pidió un producto que no pertenece a esta categoría, la API lo ignora: no queda como URL indexable
    const productoValido = productoId && data.productoActivo ? productoId : undefined;
    const params = new URLSearchParams();
    if (productoValido) params.set('producto', String(productoValido));
    if (pais) params.set('pais', pais);

    if (Astro.url.pathname.replace(/\/$/, '') !== canonicalPath) {
      if (page > 1) params.set('page', String(page));
      const qsFinal = params.toString();
      return Astro.redirect(qsFinal ? `${canonicalPath}?${qsFinal}` : canonicalPath, 301);
    }
    if (page > data.pagination.totalPages && data.pagination.totalPages > 0) {
      const last = data.pagination.totalPages;
      if (last > 1) params.set('page', String(last));
      const qsFinal = params.toString();
      return Astro.redirect(qsFinal ? `${canonicalPath}?${qsFinal}` : canonicalPath, 302);
    }
    if (productoValido !== productoPedido) {
      if (page > 1) params.set('page', String(page));
      const qsFinal = params.toString();
      return Astro.redirect(qsFinal ? `${canonicalPath}?${qsFinal}` : canonicalPath, 302);
    }

    Astro.response.headers.set('Cache-Control', CACHE_OK);
    return { status: 'ok', data };
  }
}

export type GuiaBusquedaResult =
  | { status: 'ok'; q: string; empresas: EmpresaGuia[]; paises: FiltroPais[]; pagination: Pagination }
  | { status: 'error'; q: string };

export async function loadGuiaBusqueda(Astro: AstroGlobal, lang: Lang): Promise<GuiaBusquedaResult> {
  const qs = Astro.url.searchParams;
  const q = (qs.get('q') ?? '').replace(/[^ -~ -ÿ]/g, '').trim().slice(0, 80);
  const rawPage = parseInt(qs.get('page') ?? '1', 10);
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const pais = (qs.get('pais') ?? '').replace(/[^ -~ -ÿ]/g, '').trim().slice(0, 60) || undefined;

  if (!q) {
    Astro.response.headers.set('Cache-Control', 'no-store');
    return { status: 'ok', q: '', empresas: [], paises: [], pagination: { page: 1, limit: 12, total: 0, totalPages: 0 } };
  }
  for (let intento = 0; intento < 2; intento++) {
    try {
      const data = await buscarEnGuia(q, lang, { pais, page, limit: 12 });
      if (!data) throw new Error('sin datos');
      // Las búsquedas no se cachean: dependen de lo que escribió cada persona
      Astro.response.headers.set('Cache-Control', 'no-store');
      return { status: 'ok', q, ...data };
    } catch (err) {
      console.error(`loadGuiaBusqueda falló (intento ${intento + 1}/2):`, err);
    }
  }
  Astro.response.status = 503;
  Astro.response.headers.set('Cache-Control', 'no-store');
  return { status: 'error', q };
}

// ---------------------------------------------------------------- Buscador global

export type BusquedaGlobalResult = { status: 'ok'; data: ResultadoBusquedaGlobal } | { status: 'error'; q: string };

/** Cada sección pagina por su cuenta: page = empresas/productos, pn = noticias, pr = revistas. */
export async function loadBusquedaGlobal(Astro: AstroGlobal, lang: Lang): Promise<BusquedaGlobalResult> {
  const qs = Astro.url.searchParams;
  // Las tablas son latin1: se descarta cualquier carácter que no exista ahí
  const q = (qs.get('q') ?? '').replace(/[^ -~ -ÿ]/g, '').trim().slice(0, 80);
  const pagina = (nombre: string) => {
    const raw = parseInt(qs.get(nombre) ?? '1', 10);
    return Number.isInteger(raw) && raw > 0 ? raw : 1;
  };

  if (!q) {
    Astro.response.headers.set('Cache-Control', 'no-store');
    const vacio: Pagination = { page: 1, limit: 12, total: 0, totalPages: 0 };
    return {
      status: 'ok',
      data: { q: '', empresas: { items: [], pagination: vacio }, noticias: { items: [], pagination: vacio }, revistas: { items: [], pagination: vacio }, categorias: [] },
    };
  }
  try {
    const data = await buscarGlobal(q, lang, { page: pagina('page'), pn: pagina('pn'), pr: pagina('pr'), limit: 12 });
    if (!data) throw new Error('sin datos');
    // Las búsquedas no se cachean: dependen de lo que escribió cada persona
    Astro.response.headers.set('Cache-Control', 'no-store');
    return { status: 'ok', data };
  } catch (err) {
    console.error('loadBusquedaGlobal falló:', err);
    Astro.response.status = 503;
    Astro.response.headers.set('Cache-Control', 'no-store');
    return { status: 'error', q };
  }
}

// ---------------------------------------------------------------- Home

export type HomeResult = { status: 'ok'; data: HomeData } | { status: 'error' };

// Última versión de la home que cargó bien, por idioma. Si la carga en vivo falla (backend caído,
// hosting con un pico), se le sirve esto a la visita en vez del cartel de error — "nunca mostrar el
// error" en la práctica significa "mostrar lo último que sí funcionó" mientras el proceso esté vivo.
// Solo se ve el error si este proceso Node nunca logró cargar la home ni una vez (recién reiniciado y
// la primera visita, encima, falla dos veces seguidas).
const ultimoHomeOk = new Map<Lang, HomeData>();

export async function loadHome(Astro: AstroGlobal, lang: Lang): Promise<HomeResult> {
  for (let intento = 0; intento < 2; intento++) {
    try {
      const data = await getHome(lang);
      if (!data) throw new Error('sin datos');
      ultimoHomeOk.set(lang, data);
      Astro.response.headers.set('Cache-Control', CACHE_OK);
      return { status: 'ok', data };
    } catch (err) {
      console.error(`loadHome falló (intento ${intento + 1}/2):`, err);
    }
  }

  const stale = ultimoHomeOk.get(lang);
  if (stale) {
    console.error('loadHome: sirviendo la última versión que cargó bien, tras 2 intentos fallidos');
    Astro.response.headers.set('Cache-Control', 'no-store');
    return { status: 'ok', data: stale };
  }

  Astro.response.status = 503;
  Astro.response.headers.set('Cache-Control', 'no-store');
  return { status: 'error' };
}

// ---------------------------------------------------------------- Ediciones anteriores

export type EdicionesAnterioresResult =
  | { status: 'ok'; data: ResultadoEdicionesAnteriores; filtros: FiltrosEdiciones }
  | { status: 'error'; filtros: FiltrosEdiciones };

export async function loadEdicionesAnteriores(Astro: AstroGlobal, lang: Lang): Promise<EdicionesAnterioresResult | Response> {
  const qs = Astro.url.searchParams;
  const rawPage = parseInt(qs.get('page') ?? '1', 10);
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const entero = (nombre: string): number | undefined => {
    const n = parseInt(qs.get(nombre) ?? '', 10);
    return Number.isInteger(n) && n > 0 ? n : undefined;
  };
  // Las tablas son latin1: se descarta cualquier carácter que no exista ahí
  const buscar = (qs.get('buscar') ?? '').replace(/[^ -~ -ÿ]/g, '').trim().slice(0, 100) || undefined;
  const filtros: FiltrosEdiciones = { anio: entero('anio'), desde: entero('desde'), hasta: entero('hasta'), buscar };

  try {
    const data = await getEdicionesAnteriores(lang, page, filtros);
    if (!data) throw new Error('sin datos');
    if (data.pagination.page !== page) {
      const params = new URLSearchParams(qs);
      if (data.pagination.page > 1) params.set('page', String(data.pagination.page));
      else params.delete('page');
      const qsFinal = params.toString();
      return Astro.redirect(qsFinal ? `${Astro.url.pathname}?${qsFinal}` : Astro.url.pathname, 302);
    }
    Astro.response.headers.set('Cache-Control', CACHE_OK);
    return { status: 'ok', data, filtros };
  } catch (err) {
    console.error('loadEdicionesAnteriores falló:', err);
    Astro.response.status = 503;
    Astro.response.headers.set('Cache-Control', 'no-store');
    return { status: 'error', filtros };
  }
}
