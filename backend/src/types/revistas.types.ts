import { Lang } from './noticias.types';

export type { Lang };

/** Zona clicable de una página. Coordenadas relativas (0 a 1) al tamaño de la página. */
export interface Zona {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Enlace ya armado (con seguimiento de clics para clientes) */
  href: string;
  /** Cliente asociado, si el enlace es a una empresa de VETAS */
  cliente: { id: number; nombre: string } | null;
}

export type Variante = 'thumb' | 'medium' | 'large';

export interface PaginaRevista {
  n: number;
  imagenes: Record<Variante, string>;
  zonas: Zona[];
}

export interface Revista {
  id: number;
  /** Mes de la edición ("Agosto 2026"), según el idioma */
  mes: string | null;
  total: number;
  /** Página donde está el índice de la edición, si está cargada */
  indice: number | null;
  pdf: string | null;
  /** ancho / alto de las páginas */
  ratio: number;
  contenido: { pagina: number; titulo: string }[];
  paginas: PaginaRevista[];
}

/** Resumen de una edición, para listados y el sitemap */
export interface RevistaResumen {
  id: number;
  mes: string | null;
  total: number;
}

/** Una edición en el listado de "Ediciones anteriores", con sus títulos de página */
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

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ResultadoEdicionesAnteriores {
  items: EdicionAnterior[];
  pagination: Pagination;
}
