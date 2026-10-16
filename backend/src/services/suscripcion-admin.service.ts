/**
 * Herramientas de administración de SUSCRIPTORES: listar/revisar (para encontrar altas de bots) y
 * limpiar (desactivar o borrar). Todo detrás de ADMIN_API_KEY — ver suscripcion-admin.routes.ts.
 *
 * Desactivar (ACTIVO=0) es reversible y es lo que ya hace la baja normal: una fila desactivada no recibe
 * más newsletters, pero el registro queda. Borrar es definitivo — pensado para usarlo recién después de
 * mirar una lista concreta y confirmar que son basura, nunca a ciegas por un patrón solo.
 */
import { randomBytes } from 'crypto';
import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';

export interface SuscriptorAdmin {
  id: number;
  email: string;
  nombre: string | null;
  web: string | null;
  idioma: string | null;
  activo: boolean;
  fecha: string;
  ip: string | null;
  tieneToken: boolean;
}

interface FilaSuscriptorAdmin {
  ID: number;
  EMAIL: string;
  NOMBRE: string | null;
  WEB: string | null;
  IDIOMA: string | null;
  ACTIVO: number | null;
  FECHA: string;
  IP: string | null;
  TOKEN: string | null;
}

const aSuscriptor = (f: FilaSuscriptorAdmin): SuscriptorAdmin => ({
  id: f.ID,
  email: f.EMAIL,
  nombre: f.NOMBRE,
  web: f.WEB,
  idioma: f.IDIOMA,
  activo: Number(f.ACTIVO) === 1,
  fecha: f.FECHA,
  ip: f.IP,
  tieneToken: !!f.TOKEN,
});

export interface Estadisticas {
  total: number;
  activos: number;
  inactivos: number;
  sinToken: number;
  porIdioma: Record<string, number>;
  ipsRepetidas: { ip: string; cantidad: number }[];
}

export const estadisticas = async (): Promise<Estadisticas> => {
  const [[{ total }], [{ activos }], [{ sinToken }], porIdioma, ipsRepetidas] = await Promise.all([
    sequelize.query<{ total: number }>('SELECT COUNT(*) AS total FROM SUSCRIPTORES', { type: QueryTypes.SELECT }),
    sequelize.query<{ activos: number }>('SELECT COUNT(*) AS activos FROM SUSCRIPTORES WHERE ACTIVO = 1', { type: QueryTypes.SELECT }),
    sequelize.query<{ sinToken: number }>('SELECT COUNT(*) AS sinToken FROM SUSCRIPTORES WHERE TOKEN IS NULL', { type: QueryTypes.SELECT }),
    sequelize.query<{ IDIOMA: string | null; cantidad: number }>('SELECT IDIOMA, COUNT(*) AS cantidad FROM SUSCRIPTORES GROUP BY IDIOMA', { type: QueryTypes.SELECT }),
    sequelize.query<{ IP: string; cantidad: number }>(
      `SELECT IP, COUNT(*) AS cantidad FROM SUSCRIPTORES WHERE IP IS NOT NULL AND IP <> '' GROUP BY IP HAVING COUNT(*) > 2 ORDER BY cantidad DESC LIMIT 20`,
      { type: QueryTypes.SELECT }
    ),
  ]);
  return {
    total: Number(total),
    activos: Number(activos),
    inactivos: Number(total) - Number(activos),
    sinToken: Number(sinToken),
    porIdioma: Object.fromEntries(porIdioma.map((p) => [p.IDIOMA ?? '(sin idioma)', Number(p.cantidad)])),
    ipsRepetidas: ipsRepetidas.map((r) => ({ ip: r.IP, cantidad: Number(r.cantidad) })),
  };
};

export interface FiltroListado {
  q?: string;
  ip?: string;
  activo?: boolean;
  limit: number;
  offset: number;
  orden: 'recientes' | 'antiguos';
}

export const listar = async (filtro: FiltroListado): Promise<{ items: SuscriptorAdmin[]; total: number }> => {
  const condiciones: string[] = [];
  const replacements: Record<string, unknown> = { limit: filtro.limit, offset: filtro.offset };

  if (filtro.q) {
    condiciones.push('(EMAIL LIKE :q OR NOMBRE LIKE :q OR WEB LIKE :q)');
    replacements.q = `%${filtro.q}%`;
  }
  if (filtro.ip) {
    condiciones.push('IP = :ip');
    replacements.ip = filtro.ip;
  }
  if (filtro.activo !== undefined) {
    condiciones.push('ACTIVO = :activo');
    replacements.activo = filtro.activo ? 1 : 0;
  }
  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
  const orden = filtro.orden === 'antiguos' ? 'FECHA ASC, ID ASC' : 'FECHA DESC, ID DESC';

  const [[{ total }], filas] = await Promise.all([
    sequelize.query<{ total: number }>(`SELECT COUNT(*) AS total FROM SUSCRIPTORES ${where}`, { replacements, type: QueryTypes.SELECT }),
    sequelize.query<FilaSuscriptorAdmin>(
      `SELECT ID, EMAIL, NOMBRE, WEB, IDIOMA, ACTIVO, FECHA, IP, TOKEN FROM SUSCRIPTORES ${where} ORDER BY ${orden} LIMIT :limit OFFSET :offset`,
      { replacements, type: QueryTypes.SELECT }
    ),
  ]);

  return { items: filas.map(aSuscriptor), total: Number(total) };
};

const idsValidos = (ids: unknown): number[] => {
  if (!Array.isArray(ids)) return [];
  return ids.map((v) => parseInt(String(v), 10)).filter((n) => Number.isInteger(n) && n > 0);
};

/** Desactiva (ACTIVO=0): reversible, es lo mismo que una baja normal. */
export const desactivar = async (ids: unknown): Promise<number> => {
  const lista = idsValidos(ids);
  if (lista.length === 0) return 0;
  const [, filas] = await sequelize.query('UPDATE SUSCRIPTORES SET ACTIVO = 0 WHERE ID IN (:ids)', { replacements: { ids: lista }, type: QueryTypes.UPDATE });
  return filas;
};

/** Borra definitivamente. Para usar después de mirar una lista puntual (listar/estadisticas), nunca a
 *  ciegas por un patrón solo. */
export const eliminar = async (ids: unknown): Promise<number> => {
  const lista = idsValidos(ids);
  if (lista.length === 0) return 0;
  await sequelize.query('DELETE FROM SUSCRIPTORES WHERE ID IN (:ids)', { replacements: { ids: lista }, type: QueryTypes.DELETE });
  return lista.length;
};

// ---------------------------------------------------------------------------
// Inspeccionar una tabla (solo lectura) — para poder armar un import nuevo (como el de USUARIOS, o
// alguno futuro) sin tener acceso directo a la base desde la máquina de desarrollo. El nombre de tabla no
// se puede parametrizar con replacements de Sequelize, así que se valida a mano contra un patrón estricto
// antes de interpolarlo.
// ---------------------------------------------------------------------------

const NOMBRE_TABLA_VALIDO = /^[A-Za-z0-9_]+$/;

export interface DescripcionTabla {
  columnas: { campo: string; tipo: string; nulo: string; clave: string }[];
  muestra: Record<string, unknown>[];
  total: number;
}

const describirColumnas = async (nombre: string) =>
  sequelize.query<{ Field: string; Type: string; Null: string; Key: string }>(`DESCRIBE ${nombre}`, { type: QueryTypes.SELECT });

export const describirTabla = async (nombre: string): Promise<DescripcionTabla> => {
  if (!NOMBRE_TABLA_VALIDO.test(nombre)) {
    throw new Error('Nombre de tabla inválido');
  }
  const [columnas, muestra, [{ total }]] = await Promise.all([
    describirColumnas(nombre),
    sequelize.query<Record<string, unknown>>(`SELECT * FROM ${nombre} LIMIT 5`, { type: QueryTypes.SELECT }),
    sequelize.query<{ total: number }>(`SELECT COUNT(*) AS total FROM ${nombre}`, { type: QueryTypes.SELECT }),
  ]);
  return {
    columnas: columnas.map((c) => ({ campo: c.Field, tipo: c.Type, nulo: c.Null, clave: c.Key })),
    muestra,
    total: Number(total),
  };
};

/** Cuántas filas hay por cada valor de una columna (top 30) — para entender campos tipo BORRADO/IDIOMA/
 *  ARCHIVO antes de decidir cómo filtrar un import. El nombre de columna se valida contra el DESCRIBE real
 *  de la tabla (no contra un patrón), así que no hace falta whitelist aparte. */
export const distribucionDeValores = async (nombre: string, campo: string): Promise<{ valor: unknown; cantidad: number }[]> => {
  if (!NOMBRE_TABLA_VALIDO.test(nombre)) {
    throw new Error('Nombre de tabla inválido');
  }
  const columnas = await describirColumnas(nombre);
  if (!columnas.some((c) => c.Field === campo)) {
    throw new Error('Columna inválida');
  }
  const filas = await sequelize.query<{ valor: unknown; cantidad: number }>(
    `SELECT ${campo} AS valor, COUNT(*) AS cantidad FROM ${nombre} GROUP BY ${campo} ORDER BY cantidad DESC LIMIT 30`,
    { type: QueryTypes.SELECT }
  );
  return filas.map((f) => ({ valor: f.valor, cantidad: Number(f.cantidad) }));
};

// ---------------------------------------------------------------------------
// Importar USUARIOS (anunciantes) a SUSCRIPTORES.
//
// Pensado para traer a la lista de newsletter a gente que ya tiene relación con VETAS (cargó una empresa
// en algún momento), no gente que llegó de afuera. Igual que desactivar/eliminar: primero preview (no
// escribe nada), se mira la muestra y los números, y recién después se ejecuta.
// ---------------------------------------------------------------------------

const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

interface FilaUsuarioImportable {
  ID: number;
  EMAIL: string;
  EMPRESA: string | null;
  PAIS: string | null;
}

export interface CandidatoImportacion {
  usuarioId: number;
  email: string;
  nombre: string | null;
  idioma: 'es' | 'br';
}

/** Trae USUARIOS, valida el email y deduplica (puede haber varias filas de USUARIOS con el mismo EMAIL). */
const usuariosImportables = async (): Promise<CandidatoImportacion[]> => {
  const filas = await sequelize.query<FilaUsuarioImportable>('SELECT ID, EMAIL, EMPRESA, PAIS FROM USUARIOS', {
    type: QueryTypes.SELECT,
  });
  const vistos = new Set<string>();
  const candidatos: CandidatoImportacion[] = [];
  for (const f of filas) {
    const email = (f.EMAIL ?? '').trim().toLowerCase();
    if (!email || !EMAIL_VALIDO.test(email)) continue;
    if (vistos.has(email)) continue;
    vistos.add(email);
    const pais = (f.PAIS ?? '').toLowerCase();
    const idioma: 'es' | 'br' = pais.includes('brasil') || pais.includes('brazil') ? 'br' : 'es';
    candidatos.push({ usuarioId: f.ID, email, nombre: f.EMPRESA ?? null, idioma });
  }
  return candidatos;
};

export interface PreviewImportacion {
  candidatos: number;
  yaSuscriptos: number;
  aImportar: number;
  muestra: CandidatoImportacion[];
}

const emailsYaSuscriptos = async (): Promise<Set<string>> => {
  const existentes = await sequelize.query<{ EMAIL: string }>('SELECT LOWER(EMAIL) AS EMAIL FROM SUSCRIPTORES', {
    type: QueryTypes.SELECT,
  });
  return new Set(existentes.map((e) => e.EMAIL));
};

/** Dry-run genérico: no escribe nada, compara una lista de candidatos ya armada contra SUSCRIPTORES. */
const previewImportacion = async (candidatos: CandidatoImportacion[]): Promise<PreviewImportacion> => {
  if (candidatos.length === 0) return { candidatos: 0, yaSuscriptos: 0, aImportar: 0, muestra: [] };
  const yaSuscriptosSet = await emailsYaSuscriptos();
  const nuevos = candidatos.filter((c) => !yaSuscriptosSet.has(c.email));
  return {
    candidatos: candidatos.length,
    yaSuscriptos: candidatos.length - nuevos.length,
    aImportar: nuevos.length,
    muestra: nuevos.slice(0, 10),
  };
};

export interface ResultadoImportacion {
  importados: number;
  /** Filas que no se pudieron insertar — no aborta el resto. Idempotente: como ya excluye a quien ya está
   *  en SUSCRIPTORES, correr la importación de nuevo retoma solo lo que faltó, sin duplicar nada. */
  fallidos: number;
  /** Detalle de las filas individuales que fallaron (solo cuando se pudo aislar una fila puntual), con el
   *  error real de la base — típicamente un problema de encoding en un texto viejo de la tabla de origen. */
  erroresDetalle: { email: string; error: string }[];
}

/** Hasta cuántas filas por INSERT: con listas grandes (EMAILS puede traer miles) un solo INSERT gigante
 *  puede superar max_allowed_packet en hosting compartido — se manda en lotes chicos en su lugar. */
const TAMANO_LOTE_INSERT = 300;

const insertarLote = async (lote: CandidatoImportacion[]): Promise<void> => {
  const valores: string[] = [];
  const replacements: Record<string, unknown> = {};
  lote.forEach((c, i) => {
    valores.push(`(:email${i}, :nombre${i}, :idioma${i}, 1, NOW(), :token${i})`);
    replacements[`email${i}`] = c.email;
    replacements[`nombre${i}`] = c.nombre;
    replacements[`idioma${i}`] = c.idioma;
    replacements[`token${i}`] = randomBytes(24).toString('hex');
  });
  await sequelize.query(
    `INSERT INTO SUSCRIPTORES (EMAIL, NOMBRE, IDIOMA, ACTIVO, FECHA, TOKEN) VALUES ${valores.join(', ')}`,
    { replacements, type: QueryTypes.INSERT }
  );
};

/** Inserta un lote; si falla, lo parte a la mitad y reintenta cada mitad (recursivo), hasta aislar la fila
 *  puntual que rompe el INSERT — así un solo registro con datos raros (típicamente encoding roto de una
 *  tabla legacy) no hace perder el lote de 300 entero. */
const insertarConBiseccion = async (
  lote: CandidatoImportacion[]
): Promise<{ importados: number; fallidos: { email: string; error: string }[] }> => {
  if (lote.length === 0) return { importados: 0, fallidos: [] };
  try {
    await insertarLote(lote);
    return { importados: lote.length, fallidos: [] };
  } catch (error) {
    if (lote.length === 1) {
      const mensaje = error instanceof Error ? error.message : String(error);
      console.error(`Fila de importación con error de DB (se omite): ${lote[0].email} — ${mensaje}`);
      return { importados: 0, fallidos: [{ email: lote[0].email, error: mensaje }] };
    }
    const mitad = Math.ceil(lote.length / 2);
    const [a, b] = await Promise.all([
      insertarConBiseccion(lote.slice(0, mitad)),
      insertarConBiseccion(lote.slice(mitad)),
    ]);
    return { importados: a.importados + b.importados, fallidos: [...a.fallidos, ...b.fallidos] };
  }
};

/** Ejecución genérica: inserta en SUSCRIPTORES los candidatos que todavía no estén, con TOKEN propio (para
 *  que la baja funcione desde el primer envío) y ACTIVO=1. Inserta en lotes, no todo de una; si un lote
 *  falla se bisecciona para aislar la fila puntual en vez de perder el lote completo. */
const ejecutarImportacion = async (candidatos: CandidatoImportacion[]): Promise<ResultadoImportacion> => {
  if (candidatos.length === 0) return { importados: 0, fallidos: 0, erroresDetalle: [] };
  const yaSuscriptosSet = await emailsYaSuscriptos();
  const nuevos = candidatos.filter((c) => !yaSuscriptosSet.has(c.email));
  if (nuevos.length === 0) return { importados: 0, fallidos: 0, erroresDetalle: [] };

  let importados = 0;
  const erroresDetalle: { email: string; error: string }[] = [];
  for (let i = 0; i < nuevos.length; i += TAMANO_LOTE_INSERT) {
    const lote = nuevos.slice(i, i + TAMANO_LOTE_INSERT);
    const r = await insertarConBiseccion(lote);
    importados += r.importados;
    erroresDetalle.push(...r.fallidos);
  }

  return { importados, fallidos: erroresDetalle.length, erroresDetalle: erroresDetalle.slice(0, 20) };
};

/** Dry-run: no escribe nada. Devuelve cuántos se importarían realmente y una muestra para revisar antes. */
export const previewImportarUsuarios = async (): Promise<PreviewImportacion> => previewImportacion(await usuariosImportables());

/** Ejecuta la importación de USUARIOS. */
export const importarUsuarios = async (): Promise<ResultadoImportacion> => ejecutarImportacion(await usuariosImportables());

// ---------------------------------------------------------------------------
// Importar EMAILS (lista histórica de contactos de VETAS) a SUSCRIPTORES.
//
// A diferencia de USUARIOS, EMAILS mezcla orígenes muy distintos (columna ARCHIVO): algunos son gente que
// en algún momento se anotó como lector/suscriptor de VETAS, y otros parecen listas de contactos
// recopiladas sin que nadie haya pedido nada (WEBVARIOS, AMERICA, EUROPA, ENTES, CAMARAS, etc.) — mandarles
// sin haber tenido relación real es alto riesgo de quejas de spam. Por eso acá, a diferencia de USUARIOS,
// SÍ se filtra por ARCHIVO: solo los orígenes que corresponden a gente que se registró como lector/
// suscriptor real (decisión del usuario, no un default mío). BORRADO=1 se excluye siempre.
// ---------------------------------------------------------------------------

const ARCHIVOS_EMAILS_CON_RELACION_REAL = [
  'SUSCRIPTORES',
  'LECTORES',
  'LECTORES_ARG',
  'LECTORES ARGENTINA',
  'LEC_ARG',
  'LECT_ARG',
  'LECTORES_DECO',
  'VETAS',
];

interface FilaEmailImportable {
  ID: number;
  EMAIL: string;
  NOMBRE: string | null;
  EMPRESA: string | null;
}

/** EMAILS.IDIOMA siempre es "SP" en la tabla real, así que acá se importa todo como 'es' directamente
 *  (no hay nada que inferir, a diferencia de USUARIOS con su columna PAIS). */
const emailsImportables = async (): Promise<CandidatoImportacion[]> => {
  const filas = await sequelize.query<FilaEmailImportable>(
    `SELECT ID, EMAIL, NOMBRE, EMPRESA FROM EMAILS WHERE BORRADO = 0 AND ARCHIVO IN (:archivos)`,
    { replacements: { archivos: ARCHIVOS_EMAILS_CON_RELACION_REAL }, type: QueryTypes.SELECT }
  );
  const vistos = new Set<string>();
  const candidatos: CandidatoImportacion[] = [];
  for (const f of filas) {
    const email = (f.EMAIL ?? '').trim().toLowerCase();
    if (!email || !EMAIL_VALIDO.test(email)) continue;
    if (vistos.has(email)) continue;
    vistos.add(email);
    const nombre = (f.NOMBRE ?? '').trim() || (f.EMPRESA ?? '').trim() || null;
    candidatos.push({ usuarioId: f.ID, email, nombre, idioma: 'es' });
  }
  return candidatos;
};

/** Dry-run: no escribe nada. */
export const previewImportarEmails = async (): Promise<PreviewImportacion> => previewImportacion(await emailsImportables());

/** Ejecuta la importación de EMAILS (solo los orígenes de ARCHIVOS_EMAILS_CON_RELACION_REAL, BORRADO=0). */
export const importarEmails = async (): Promise<ResultadoImportacion> => ejecutarImportacion(await emailsImportables());
