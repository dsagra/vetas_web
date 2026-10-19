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
  get<{ items: NoticiaResumen[]; pagination: Pagination }>(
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
  get<{ items: Feria[]; pagination: Pagination }>(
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

export const getRevistas = (lang: Lang) => get<RevistaResumen[]>(`/revistas?lang=${lang}`);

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
  return get<ResultadoEdicionesAnteriores>(`/revistas/anteriores?${params.toString()}`);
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
export const getGuiaArbol = (lang: Lang) => get<RubroArbol[]>(`/guia/categorias?lang=${lang}`, 15000);

// Cada página de categoría corre ~6 consultas pesadas en MySQL. Un robot que recorre combinaciones de ?producto=
// o ?pais= (octubre 2026) saturaba el hosting con 503: se guarda el resultado un minuto y los pedidos idénticos
// simultáneos comparten una sola llamada. Los errores y los 404 no se guardan.
const RESULTADOS_TTL_MS = 60_000;
const RESULTADOS_MAX = 300;
const resultadosCache = new Map<string, { value: ResultadosGuia; expires: number }>();
const resultadosEnCurso = new Map<string, Promise<ResultadosGuia | null>>();

export const getGuiaResultados = (
  id: number,
  lang: Lang,
  op: { producto?: number; pais?: string; page?: number; limit?: number } = {}
) => {
  const params = new URLSearchParams({ lang, page: String(op.page ?? 1), limit: String(op.limit ?? 12) });
  if (op.producto) params.set('producto', String(op.producto));
  if (op.pais) params.set('pais', op.pais);
  const path = `/guia/categorias/${id}?${params.toString()}`;

  const guardado = resultadosCache.get(path);
  if (guardado && guardado.expires > Date.now()) return Promise.resolve<ResultadosGuia | null>(guardado.value);
  const enCurso = resultadosEnCurso.get(path);
  if (enCurso) return enCurso;

  const pedido = get<ResultadosGuia>(path, 15000)
    .then((value) => {
      if (value) {
        if (resultadosCache.size >= RESULTADOS_MAX) resultadosCache.clear(); // tope simple: evita crecer sin límite
        resultadosCache.set(path, { value, expires: Date.now() + RESULTADOS_TTL_MS });
      }
      return value;
    })
    .finally(() => resultadosEnCurso.delete(path));
  resultadosEnCurso.set(path, pedido);
  return pedido;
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
export const getHome = (lang: Lang) => get<HomeData>(`/home?lang=${lang}`, 15000);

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
