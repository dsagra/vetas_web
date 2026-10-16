import { Lang } from './noticias.types';
import { NoticiaResumen } from './noticias.types';
import { Feria } from './ferias.types';

export type { Lang };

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
