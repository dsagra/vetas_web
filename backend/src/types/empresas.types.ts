import { NoticiaResumen } from './noticias.types';

export type { Lang } from './noticias.types';

export interface Enlace {
  texto: string;
  href: string;
}

export type RedId = 'facebook' | 'instagram' | 'youtube' | 'linkedin' | 'tiktok' | 'twitter';

export interface RedSocial {
  /** Identifica la red para elegir el ícono; el texto visible es siempre el nombre de la red, no cambia por idioma */
  id: RedId;
  href: string;
}

export interface ProductoEmpresa {
  id: number;
  imagen: string;
  /** null cuando el anunciante lo dejó "Sin categorizar": igual se muestra en la ficha, solo que sin chip de rubro propio. */
  rubroId: number | null;
  rubro: string;
  descripcion: string;
  /** ID de YouTube */
  video: string | null;
  catalogo: string | null;
  /** El anunciante lo marcó como destacado desde el panel: se muestra primero y con una marca en la ficha. */
  destacado: boolean;
}

export interface VideoEmpresa {
  id: string;
  titulo: string;
}

export interface Ubicacion {
  texto: string;
  lat: number | null;
  lon: number | null;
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
  /** Un cliente inactivo solo muestra su nombre (igual que el CGI) */
  activo: boolean;
  logo: string;
  /** Párrafos de texto plano */
  descripcion: string[];
  /** true si no hay texto en el idioma pedido y se muestra el original */
  descripcionOriginal: boolean;
  pais: string;
  ciudad: string;
  ubicacion: Ubicacion | null;
  contacto: {
    /** Texto del sitio; el enlace va por /api/empresas/:id/ir/web para contar el clic */
    web: string | null;
    telefono: Enlace | null;
    whatsapp: string | null;
    redes: RedSocial[];
  };
  formulario: {
    /** Cliente que quiere el formulario abierto desde el inicio (USUARIOS.INF = 1) */
    abierto: boolean;
    /** Campos extra del cliente, ya saneados */
    extrasHtml: string;
  };
  hero: { video: string | null; slider: string[] };
  rubros: { id: number; nombre: string; cantidad: number }[];
  productos: ProductoEmpresa[];
  videos: VideoEmpresa[];
  noticias: NoticiaResumen[];
  distribuidores: Distribuidor[];
}
