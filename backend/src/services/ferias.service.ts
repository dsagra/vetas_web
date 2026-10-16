import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import { cached } from '../utils/cache';
import { Feria, PrecisionFecha } from '../types/ferias.types';

const LIST_TTL = 5 * 60_000;

interface FeriaRow {
  ID: number;
  NOMBRE: string | null;
  PAIS: string | null;
  INICIO: string | null;
  FIN: string | null;
  SITE: string | null;
}

// Próximas y en curso. Si la feria no tiene FIN cargado, cuenta el día de inicio.
const VIGENTES = '(INICIO IS NOT NULL AND YEAR(INICIO) > 0 AND (INICIO >= CURDATE() OR FIN >= CURDATE()))';

/** Deja solo URLs http(s) válidas; agrega https:// si falta el esquema (en la base hay valores sin él). */
export const normalizarSitio = (raw: string | null): string | null => {
  const value = (raw ?? '').trim();
  if (value === '' || value.toUpperCase() === 'NULL') return null;
  const conEsquema = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(conEsquema);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
};

/**
 * MySQL acepta fechas incompletas ("2027-00-00": solo año; "2027-04-00": año y mes).
 * Se devuelven siempre como fecha válida (primer día) más la precisión, para que nada aguas abajo se rompa.
 */
export const parseFecha = (raw: string | null): { iso: string; precision: PrecisionFecha } | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw ?? '');
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y === 0) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (mo === 0) return { iso: `${m[1]}-01-01`, precision: 'anio' };
  if (mo > 12) return null;
  if (d === 0) return { iso: `${m[1]}-${pad(mo)}-01`, precision: 'mes' };
  // Valida que el día exista (p. ej. 2026-02-31 no)
  const fecha = new Date(`${m[1]}-${pad(mo)}-${pad(d)}T00:00:00Z`);
  if (Number.isNaN(fecha.getTime()) || fecha.getUTCDate() !== d) return null;
  return { iso: `${m[1]}-${pad(mo)}-${pad(d)}`, precision: 'dia' };
};

const toFeria = (r: FeriaRow): Feria | null => {
  const inicio = parseFecha(r.INICIO);
  if (!inicio) return null;
  const fin = parseFecha(r.FIN);
  return {
    id: r.ID,
    nombre: (r.NOMBRE ?? '').trim(),
    pais: (r.PAIS ?? '').trim(),
    inicio: inicio.iso,
    precision: inicio.precision,
    // Un fin incompleto o anterior al inicio no aporta: se toma el inicio
    fin: fin && fin.precision === 'dia' && fin.iso >= inicio.iso ? fin.iso : inicio.iso,
    sitio: normalizarSitio(r.SITE),
  };
};

/** Escapa los comodines de LIKE para que la búsqueda sea literal. */
const likePattern = (q: string) => `%${q.replace(/[\\%_]/g, '\\$&')}%`;

const consultar = async (page: number, limit: number, q: string) => {
  const offset = (page - 1) * limit;
  const filtroTexto = q ? ' AND (NOMBRE LIKE :q OR PAIS LIKE :q)' : '';
  const replacements = { q: likePattern(q), limit, offset };

  const [{ total }] = await sequelize.query<{ total: number }>(
    `SELECT COUNT(*) AS total FROM FERIAS WHERE ${VIGENTES}${filtroTexto}`,
    { replacements, type: QueryTypes.SELECT }
  );
  const rows = await sequelize.query<FeriaRow>(
    `SELECT ID, NOMBRE, PAIS, DATE_FORMAT(INICIO, '%Y-%m-%d') AS INICIO, DATE_FORMAT(FIN, '%Y-%m-%d') AS FIN, SITE
     FROM FERIAS WHERE ${VIGENTES}${filtroTexto}
     ORDER BY INICIO ASC, ID ASC LIMIT :limit OFFSET :offset`,
    { replacements, type: QueryTypes.SELECT }
  );
  return {
    items: rows.map(toFeria).filter((f): f is Feria => f !== null),
    pagination: { page, limit, total: Number(total), totalPages: Math.ceil(Number(total) / limit) },
  };
};

export const listarFerias = (page: number, limit: number, q: string) =>
  // Las búsquedas de texto libre no se cachean (evita llenar la caché con términos sueltos)
  q ? consultar(page, limit, q) : cached(`ferias:list:${page}:${limit}`, LIST_TTL, () => consultar(page, limit, q));
