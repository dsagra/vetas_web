import type { Lang } from './i18n';

const API_URL = (process.env.API_URL || import.meta.env.API_URL || 'https://www.vetas.com/api').replace(/\/$/, '');

export interface NoticiaResumen {
  id: number;
  titulo: string;
  copete: string;
  fecha: string | null;
  imagen: string;
}

export type Motivo = 'tema' | 'popular' | 'reciente';

export interface NoticiaRecomendada extends NoticiaResumen {
  motivo: Motivo;
}

export interface NoticiaVecina {
  id: number;
  titulo: string;
}

export interface Noticia extends NoticiaResumen {
  nota: string;
  fuente: string | null;
  empresa: { id: number; logo: string } | null;
  galeria: string[];
  relacionadas: NoticiaRecomendada[];
  anterior: NoticiaVecina | null;
  siguiente: NoticiaVecina | null;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/** Datos del visitante real, para que la API pueda distinguir robots de personas al contar exposiciones
 *  (sin esto la API solo ve la conexión del propio servidor de Astro). */
const encabezadosVisitante = (visitante?: Request): Record<string, string> => {
  if (!visitante) return {};
  const ua = visitante.headers.get('user-agent');
  const ip = visitante.headers.get('x-forwarded-for') || visitante.headers.get('x-real-ip');
  return { ...(ua ? { 'User-Agent': ua } : {}), ...(ip ? { 'X-Forwarded-For': ip } : {}) };
};

async function get<T>(path: string, timeoutMs = 8000, visitante?: Request): Promise<T | null> {
  const res = await fetch(`${API_URL}${path}`, { headers: encabezadosVisitante(visitante), signal: AbortSignal.timeout(timeoutMs) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API ${res.status} en ${path}`);
  const json = await res.json();
  return json.data as T;
}

// Listados públicos (sin datos del visitante): se guardan 1 minuto y, si vencen, se sigue mostrando la última copia
// (hasta 6 h) mientras se renueva por detrás. Con la API lenta o caída (octubre 2026: 503 en todo el sitio por un
// barrido de robots) la página sale igual en vez de esperar el timeout y dar error. Los pedidos idénticos
// simultáneos comparten una sola llamada. Los errores y los 404 no se guardan.
const CACHE_TTL_MS = 60_000;
const CACHE_STALE_MS = 6 * 3_600_000;
const CACHE_MAX = 500;
const cacheListados = new Map<string, { value: unknown; fresco: number; vence: number }>();
const llamadasEnCurso = new Map<string, Promise<unknown>>();

function getCacheado<T>(path: string, timeoutMs = 8000): Promise<T | null> {
  const hit = cacheListados.get(path);
  const ahora = Date.now();
  if (hit && hit.fresco > ahora) return Promise.resolve(hit.value as T);

  const renovar = (): Promise<T | null> => {
    let p = llamadasEnCurso.get(path) as Promise<T | null> | undefined;
    if (!p) {
      p = get<T>(path, timeoutMs)
        .then((value) => {
          if (value !== null) {
            if (cacheListados.size >= CACHE_MAX) cacheListados.clear(); // tope simple: no crece sin límite
            const t = Date.now();
            cacheListados.set(path, { value, fresco: t + CACHE_TTL_MS, vence: t + CACHE_STALE_MS });
          }
          return value;
        })
        .finally(() => llamadasEnCurso.delete(path));
      llamadasEnCurso.set(path, p);
    }
    return p;
  };

  if (hit && hit.vence > ahora) {
    renovar().catch(() => {}); // si falla se sigue sirviendo la copia vieja
    return Promise.resolve(hit.value as T);
  }
  return renovar();
}

async function post<T>(path: string, body: unknown, timeoutMs = 8000, visitante?: Request): Promise<T | null> {
  const res = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...encabezadosVisitante(visitante) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API ${res.status} en ${path}`);
  const json = await res.json();
  return json.data as T;
}

// Timeout más largo que el default, igual que getHome: loadIndex/loadArticle reintentan y tienen
// respaldo con la última versión buena si esto falla (ver pages.ts).
export const getNoticias = (lang: Lang, page: number, limit = 9) =>
  getCacheado<{ items: NoticiaResumen[]; pagination: Pagination }>(
    `/noticias?lang=${lang}&page=${page}&limit=${limit}`,
    15000
  );

export const getNoticia = (id: number, lang: Lang) => get<Noticia>(`/noticias/${id}?lang=${lang}`, 15000);

export interface SiteConfig {
  revista: number | null;
  mueble: number | null;
  guia: number | null;
}

const CONFIG_TTL_MS = 5 * 60_000;
let configCache: { value: SiteConfig; expires: number } | null = null;

/** IDs de las ediciones vigentes. Cachea en memoria y nunca lanza: el menú no debe romper la página. */
export async function getSiteConfig(): Promise<SiteConfig> {
  if (configCache && configCache.expires > Date.now()) return configCache.value;
  try {
    const value = await get<SiteConfig>('/config');
    if (value) {
      configCache = { value, expires: Date.now() + CONFIG_TTL_MS };
      return value;
    }
  } catch (err) {
    console.error('getSiteConfig falló:', err);
  }
  // Ante un fallo, se reutiliza lo último conocido (aunque esté vencido)
  return configCache?.value ?? { revista: null, mueble: null, guia: null };
}

export type PrecisionFecha = 'dia' | 'mes' | 'anio';

export interface Feria {
  id: number;
  nombre: string;
  pais: string;
  inicio: string;
  /** Hay ferias con solo año o año y mes cargados */
  precision?: PrecisionFecha;
  fin: string;
  sitio: string | null;
}

export const getFerias = (page: number, q: string, limit = 12) =>
  getCacheado<{ items: Feria[]; pagination: Pagination }>(
    `/ferias?page=${page}&limit=${limit}${q ? `&q=${encodeURIComponent(q)}` : ''}`
  );

export interface Zona {
  x: number;
  y: number;
  w: number;
  h: number;
  href: string;
  cliente: { id: number; nombre: string } | null;
}

export interface PaginaRevista {
  n: number;
  imagenes: { thumb: string; medium: string; large: string };
  zonas: Zona[];
}

export interface Revista {
  id: number;
  mes: string | null;
  total: number;
  indice: number | null;
  pdf: string | null;
  ratio: number;
  contenido: { pagina: number; titulo: string }[];
  paginas: PaginaRevista[];
}

// Timeout más largo que el default, igual que getHome/getNoticias: loadReader reintenta (ver pages.ts).
export const getRevista = (id: number, lang: Lang) => get<Revista>(`/revistas/${id}?lang=${lang}`, 15000);

export interface RevistaResumen {
  id: number;
  mes: string | null;
  total: number;
}

export const getRevistas = (lang: Lang) => getCacheado<RevistaResumen[]>(`/revistas?lang=${lang}`);

// ---------------------------------------------------------------- Ediciones anteriores

export interface EdicionAnterior {
  id: number;
  mes: string | null;
  anio: number | null;
  portada: string;
  bullets: { pagina: number; titulo: string }[];
}

export interface FiltrosEdiciones {
  anio?: number;
  desde?: number;
  hasta?: number;
  buscar?: string;
}

export interface ResultadoEdicionesAnteriores {
  items: EdicionAnterior[];
  pagination: Pagination;
}

export const getEdicionesAnteriores = (lang: Lang, page: number, filtros: FiltrosEdiciones = {}) => {
  const params = new URLSearchParams({ lang, page: String(page) });
  if (filtros.anio) params.set('anio', String(filtros.anio));
  if (filtros.desde) params.set('desde', String(filtros.desde));
  if (filtros.hasta) params.set('hasta', String(filtros.hasta));
  if (filtros.buscar) params.set('buscar', filtros.buscar);
  return getCacheado<ResultadoEdicionesAnteriores>(`/revistas/anteriores?${params.toString()}`);
};

export interface Enlace {
  texto: string;
  href: string;
}

export type RedId = 'facebook' | 'instagram' | 'youtube' | 'linkedin' | 'tiktok' | 'twitter';

export interface RedSocial {
  id: RedId;
  href: string;
}

export interface Ubicacion {
  texto: string;
  lat: number | null;
  lon: number | null;
}

export interface ProductoEmpresa {
  id: number;
  imagen: string;
  rubroId: number;
  rubro: string;
  descripcion: string;
  video: string | null;
  catalogo: string | null;
}

export interface Distribuidor {
  id: number;
  nombre: string;
  pais: string;
  tipo: string;
  web: Enlace | null;
  email: string | null;
  telefono: Enlace | null;
  ubicacion: Ubicacion | null;
}

export interface EmpresaPerfil {
  id: number;
  nombre: string;
  activo: boolean;
  logo: string;
  descripcion: string[];
  descripcionOriginal: boolean;
  pais: string;
  ciudad: string;
  ubicacion: Ubicacion | null;
  contacto: { web: string | null; telefono: Enlace | null; whatsapp: string | null; redes: RedSocial[] };
  formulario: { abierto: boolean; extrasHtml: string };
  hero: { video: string | null; slider: string[] };
  rubros: { id: number; nombre: string; cantidad: number }[];
  productos: ProductoEmpresa[];
  videos: { id: string; titulo: string }[];
  noticias: NoticiaResumen[];
  distribuidores: Distribuidor[];
}

export const getEmpresa = (id: number, lang: Lang, preview = false) =>
  get<EmpresaPerfil>(`/empresas/${id}?lang=${lang}${preview ? '&preview=1' : ''}`);

export const getEmpresas = () => get<{ id: number; nombre: string }[]>('/empresas');

// ---------------------------------------------------------------- Guía Internacional

export interface RubroArbolHijo {
  id: number;
  codigo: string;
  nombre: string;
  empresas: number;
}

export interface RubroArbol {
  id: number;
  codigo: string;
  nombre: string;
  empresas: number;
  subcategorias?: RubroArbolHijo[];
}

export interface FiltroProducto {
  id: number;
  nombre: string;
  cantidad: number;
}

export interface FiltroPais {
  pais: string;
  cantidad: number;
}

export interface EmpresaGuia {
  id: number;
  nombre: string;
  pais: string;
  logo: string;
  imagen: string | null;
  descripcion: string;
  /** Si no es null, la empresa no tiene ficha propia y hay que ir directo a su sitio */
  externo: string | null;
}

export type NivelRubro = 1 | 2 | 3;

export interface CategoriaGuia {
  id: number;
  codigo: string;
  nombre: string;
  nivel: NivelRubro;
  padre: { id: number; nombre: string } | null;
}

export interface ResultadosGuia {
  categoria: CategoriaGuia;
  productoActivo: { id: number; nombre: string } | null;
  productos: FiltroProducto[];
  paises: FiltroPais[];
  empresas: EmpresaGuia[];
  pagination: Pagination;
}

export interface ResultadosBusquedaGuia {
  empresas: EmpresaGuia[];
  paises: FiltroPais[];
  pagination: Pagination;
}

// Timeout más largo que el default, igual que home/noticias: loadGuiaArbol/loadGuiaCategoria/
// loadGuiaBusqueda reintentan (y el árbol además tiene respaldo con la última versión buena) si esto falla.
export const getGuiaArbol = (lang: Lang) => getCacheado<RubroArbol[]>(`/guia/categorias?lang=${lang}`, 15000);

export const getGuiaResultados = (
  id: number,
  lang: Lang,
  op: { producto?: number; pais?: string; page?: number; limit?: number } = {}
) => {
  const params = new URLSearchParams({ lang, page: String(op.page ?? 1), limit: String(op.limit ?? 12) });
  if (op.producto) params.set('producto', String(op.producto));
  if (op.pais) params.set('pais', op.pais);
  return getCacheado<ResultadosGuia>(`/guia/categorias/${id}?${params.toString()}`, 15000);
};

export const buscarEnGuia = (
  q: string,
  lang: Lang,
  op: { pais?: string; page?: number; limit?: number } = {}
) => {
  const params = new URLSearchParams({ q, lang, page: String(op.page ?? 1), limit: String(op.limit ?? 12) });
  if (op.pais) params.set('pais', op.pais);
  return get<ResultadosBusquedaGuia>(`/guia/buscar?${params.toString()}`, 15000);
};

// ---------------------------------------------------------------- Buscador global

export type EmpresaBusqueda = EmpresaGuia;

export interface RevistaBusqueda {
  revista: number;
  pagina: number;
  titulo: string;
  imagen: string;
}

export interface CategoriaBusqueda {
  id: number;
  nombre: string;
}

export interface ResultadoBusquedaGlobal {
  q: string;
  empresas: { items: EmpresaBusqueda[]; pagination: Pagination };
  noticias: { items: NoticiaResumen[]; pagination: Pagination };
  revistas: { items: RevistaBusqueda[]; pagination: Pagination };
  categorias: CategoriaBusqueda[];
}

export const buscarGlobal = (
  q: string,
  lang: Lang,
  op: { page?: number; pn?: number; pr?: number; limit?: number } = {}
) => {
  const params = new URLSearchParams({
    q,
    lang,
    page: String(op.page ?? 1),
    pn: String(op.pn ?? 1),
    pr: String(op.pr ?? 1),
    limit: String(op.limit ?? 12),
  });
  return get<ResultadoBusquedaGlobal>(`/search?${params.toString()}`);
};

// ---------------------------------------------------------------- Home

export interface RevistaDestacada {
  id: number;
  mes: string | null;
  portada: string;
  bullets: { pagina: number; titulo: string }[];
}

export interface ProductoDestacado {
  id: number;
  cliente: number;
  empresa: string;
  titulo: string;
  imagen: string;
  logo: string;
  destacado: boolean;
}

export interface VideoDestacado {
  id: number;
  cliente: number;
  empresa: string;
  titulo: string;
  video: string;
}

export interface AvisoAleatorio {
  cliente: number;
  empresa: string;
  imagen: string;
}

export interface HomeData {
  revista: RevistaDestacada | null;
  guia: RevistaDestacada | null;
  productos: ProductoDestacado[];
  noticias: NoticiaResumen[];
  ferias: Feria[];
  videos: VideoDestacado[];
  avisos: AvisoAleatorio[];
}

// Timeout más largo que el default: es la página más visitada, vale la pena esperar un poco más antes
// de darla por perdida (ver loadHome, que además reintenta y tiene un último respaldo si esto falla).
export const getHome = (lang: Lang) => getCacheado<HomeData>(`/home?lang=${lang}`, 15000);

// ---------------------------------------------------------------- Banners

export interface BannerElegido {
  id: number;
  cliente: number;
  empresa: string;
  archivo: string;
  enlace: string | null;
  ancho: number;
  alto: number;
}

export const getBanner = (posicion: 'hero' | 'cuerpo', ancho: number, lang: Lang, visitante?: Request) =>
  get<BannerElegido | null>(`/banners?posicion=${posicion}&ancho=${ancho}&lang=${lang}`, 8000, visitante);

/** Varios banners en una sola ida y vuelta (evita abrir N requests en paralelo, ver HomeView). La
 *  elección en sí es instantánea (caché en memoria, ver banners.service#elegirBanners); el único caso
 *  que puede tardar es la primera visita después de un deploy/reinicio, que dispara la carga del caché. */
export const getBanners = (items: { posicion: 'hero' | 'cuerpo'; ancho: number }[], lang: Lang, visitante?: Request) =>
  post<(BannerElegido | null)[]>('/banners/batch', { lang, items }, 8000, visitante);
