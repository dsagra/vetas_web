export type Lang = 'es' | 'en' | 'br';

export interface NoticiaResumen {
  id: number;
  titulo: string;
  copete: string;
  fecha: string | null;
  imagen: string;
}

export type MotivoRecomendacion = 'tema' | 'popular' | 'reciente';

export interface NoticiaRecomendada extends NoticiaResumen {
  motivo: MotivoRecomendacion;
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
  /** Nota anterior (más antigua) y siguiente (más nueva) */
  anterior: NoticiaVecina | null;
  siguiente: NoticiaVecina | null;
}

export type FuenteVisita = 'web' | 'newsletter' | 'facebook' | 'otra' | 'search';

/** Módulo de la página desde el que se llegó a la nota (para medir qué recomendación funciona) */
export type ModuloOrigen = 'tema' | 'popular' | 'reciente' | 'anterior' | 'siguiente';
