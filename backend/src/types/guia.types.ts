import { Lang } from './noticias.types';

export type { Lang };

/** Nivel dentro del árbol de rubros: 1 = familia, 2 = subcategoría (la que se ve en /guia), 3 = producto puntual */
export type NivelRubro = 1 | 2 | 3;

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
  /** Empresas activas en la guía bajo este rubro y todos sus hijos */
  empresas: number;
  /** Solo en las familias (nivel 1) */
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
  /** Rubro + producto + descripción a mostrar; vacío si el cliente pidió no publicarlo (NOPUBLICARUBRO) */
  descripcion: string;
  /** Si no es null, la empresa no tiene ficha propia (SINDINAMICA) y hay que ir directo a su sitio */
  externo: string | null;
}

export interface CategoriaGuia {
  id: number;
  codigo: string;
  nombre: string;
  nivel: NivelRubro;
  /** Rubro contenedor (para el "volver"); null en las familias */
  padre: { id: number; nombre: string } | null;
}

export interface ResultadosGuia {
  categoria: CategoriaGuia;
  /** Filtro de producto activo, si se eligió uno puntual */
  productoActivo: { id: number; nombre: string } | null;
  productos: FiltroProducto[];
  paises: FiltroPais[];
  empresas: EmpresaGuia[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}
