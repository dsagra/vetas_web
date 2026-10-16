import { Lang } from './noticias.types';

export type { Lang };

/** "hero" = banne2() del CGI viejo (un solo banner grande); "cuerpo" = banne() (los banners chicos repetidos) */
export type PosicionBanner = 'hero' | 'cuerpo';

export interface BannerElegido {
  id: number;
  cliente: number;
  empresa: string;
  archivo: string;
  enlace: string | null;
  ancho: number;
  alto: number;
}
