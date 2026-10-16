/**
 * Similitud de textos (TF-IDF + coseno) para recomendar notas relacionadas.
 * Funciones puras, sin acceso a la base, para poder probarlas con datos reales.
 */
import { Lang } from '../types/noticias.types';

export interface Doc {
  id: number;
  fecha: string | null;
  titulo: string;
  copete: string;
  visitas: number;
  /** Las notas de slider no se recomiendan (igual que en el CGI), pero sí pueden ser origen */
  slider: boolean;
}

export type Motivo = 'tema' | 'popular' | 'reciente';

export interface Recomendada {
  doc: Doc;
  motivo: Motivo;
}

// Palabras vacías frecuentes (sin tildes, ya normalizadas). Las de menos de 4 letras se descartan aparte.
const STOP: Record<Lang, Set<string>> = {
  es: new Set(
    'para como pero sobre tambien desde entre hasta donde cuando durante todos otros esta este estos estas cada sido sera seran puede pueden hace hacia segun mientras mismo misma tiene tienen fueron esas esos aquel ademas aunque otra otras nuevo nueva nuevos nuevas mas muy sino solo cual cuales quien quienes'.split(' ')
  ),
  en: new Set(
    'with that this from have will their which about after were been more also into over than them they when what where while such most other some these those would could should between during through under each many much your only very just like being'.split(' ')
  ),
  br: new Set(
    'para como mais pelo pela pelos pelas entre sobre depois dos das uma umas uns seu sua seus suas tambem porque quando onde foram sera pode podem essa esse isso este esta cada muito ainda mesmo tem sao nova novo novos novas apos ate'.split(' ')
  ),
};

/** Quita tildes, pasa a minúsculas y separa en palabras. */
const tokenize = (text: string, lang: Lang): string[] => {
  const words = text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ');
  const out: string[] = [];
  for (const w of words) {
    if (w.length < 4 || /^\d+$/.test(w) || STOP[lang].has(w)) continue;
    out.push(stem(w));
  }
  return out;
};

/** Reducción de plurales muy básica ("bosques" -> "bosque", "arboles" -> "arbol"). */
const stem = (w: string): string => {
  if (w.length > 5 && w.endsWith('es')) return w.slice(0, -2);
  if (w.length > 4 && w.endsWith('s')) return w.slice(0, -1);
  return w;
};

type Vector = Map<string, number>;

const TITLE_WEIGHT = 3;

const termCounts = (titulo: string, copete: string, lang: Lang): Vector => {
  const counts: Vector = new Map();
  for (const t of tokenize(titulo, lang)) counts.set(t, (counts.get(t) ?? 0) + TITLE_WEIGHT);
  for (const t of tokenize(copete, lang)) counts.set(t, (counts.get(t) ?? 0) + 1);
  return counts;
};

export interface Index {
  docs: Doc[];
  lang: Lang;
  idf: Map<string, number>;
  vectors: Map<number, { vec: Vector; norm: number }>;
}

const weigh = (counts: Vector, idf: Map<string, number>, total: number) => {
  const vec: Vector = new Map();
  let sum = 0;
  for (const [term, tf] of counts) {
    // Un término que no está en el corpus es raro: se le da el IDF máximo
    const w = (1 + Math.log(tf)) * (idf.get(term) ?? Math.log(total + 1) + 1);
    vec.set(term, w);
    sum += w * w;
  }
  return { vec, norm: Math.sqrt(sum) };
};

export const buildIndex = (docs: Doc[], lang: Lang): Index => {
  const counts = new Map<number, Vector>();
  const df = new Map<string, number>();
  for (const d of docs) {
    const c = termCounts(d.titulo, d.copete, lang);
    counts.set(d.id, c);
    for (const term of c.keys()) df.set(term, (df.get(term) ?? 0) + 1);
  }
  const n = docs.length;
  const idf = new Map<string, number>();
  for (const [term, f] of df) idf.set(term, Math.log((n + 1) / (f + 1)) + 1);

  const vectors = new Map<number, { vec: Vector; norm: number }>();
  for (const d of docs) vectors.set(d.id, weigh(counts.get(d.id)!, idf, n));
  return { docs, lang, idf, vectors };
};

const cosine = (a: { vec: Vector; norm: number }, b: { vec: Vector; norm: number }): number => {
  if (a.norm === 0 || b.norm === 0) return 0;
  const [small, big] = a.vec.size <= b.vec.size ? [a.vec, b.vec] : [b.vec, a.vec];
  let dot = 0;
  for (const [term, w] of small) {
    const o = big.get(term);
    if (o !== undefined) dot += w * o;
  }
  return dot / (a.norm * b.norm);
};

const MIN_SCORE = 0.08;
const POPULAR_WINDOW_DAYS = 60;

export interface Origen {
  id: number;
  titulo: string;
  copete: string;
}

/**
 * Mezcla estable (mismo resultado para todos los lectores):
 *  - hasta 3 por tema (similitud de texto),
 *  - 1 de las más leídas en los últimos 60 días,
 *  - el resto (hasta completar `total`) las más recientes.
 */
export const recomendar = (index: Index, origen: Origen, hoy: Date, total = 5): Recomendada[] => {
  const candidatos = index.docs.filter((d) => d.id !== origen.id && !d.slider);
  const elegidas: Recomendada[] = [];
  const usadas = new Set<number>();
  const tomar = (doc: Doc, motivo: Motivo) => {
    elegidas.push({ doc, motivo });
    usadas.add(doc.id);
  };

  // 1) Por tema
  const base = weigh(termCounts(origen.titulo, origen.copete, index.lang), index.idf, index.docs.length);
  const puntuadas = candidatos
    .map((doc) => ({ doc, score: cosine(base, index.vectors.get(doc.id)!) }))
    .filter((x) => x.score >= MIN_SCORE)
    // A igual similitud, la más nueva (los docs ya vienen ordenados por fecha desc)
    .sort((a, b) => b.score - a.score || (b.doc.fecha ?? '').localeCompare(a.doc.fecha ?? '') || b.doc.id - a.doc.id);
  for (const x of puntuadas.slice(0, 3)) tomar(x.doc, 'tema');

  // 2) La más leída de los últimos 60 días
  const desde = new Date(hoy.getTime() - POPULAR_WINDOW_DAYS * 86_400_000).toISOString().slice(0, 10);
  const populares = candidatos
    .filter((d) => !usadas.has(d.id) && d.fecha !== null && d.fecha >= desde)
    .sort((a, b) => b.visitas - a.visitas || b.id - a.id);
  if (populares[0]) tomar(populares[0], 'popular');

  // 3) Completar con las más recientes
  for (const d of candidatos) {
    if (elegidas.length >= total) break;
    if (!usadas.has(d.id)) tomar(d, 'reciente');
  }
  return elegidas;
};

/** Nota anterior (más antigua) y siguiente (más nueva) en orden cronológico. */
export const vecinas = (docs: Doc[], id: number): { anterior: Doc | null; siguiente: Doc | null } => {
  // docs viene ordenado de más nueva a más antigua
  const i = docs.findIndex((d) => d.id === id);
  if (i === -1) return { anterior: null, siguiente: null };
  return { anterior: docs[i + 1] ?? null, siguiente: docs[i - 1] ?? null };
};
