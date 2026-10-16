import { Lang } from './noticias.types';

export type { Lang };

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface EmpresaBusqueda {
  id: number;
  nombre: string;
  pais: string;
  logo: string;
  imagen: string | null;
  descripcion: string;
  /** Si no es null, la empresa no tiene ficha propia (SINDINAMICA) y hay que ir directo a su sitio */
  externo: string | null;
}

export interface NoticiaBusqueda {
  id: number;
  titulo: string;
  copete: string;
  fecha: string | null;
  imagen: string;
}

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
  noticias: { items: NoticiaBusqueda[]; pagination: Pagination };
  revistas: { items: RevistaBusqueda[]; pagination: Pagination };
  categorias: CategoriaBusqueda[];
}
