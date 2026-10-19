/**
 * Analítica de VETAS IA: embudo (conversación -> lista de materiales -> proveedores vistos -> clics) y demanda
 * sin proveedor. Registrar NUNCA rompe el chat: si las tablas todavía no existen en este entorno, se avisa una
 * vez en el log y se sigue. No se guarda el texto de lo que escribe la gente, solo qué proyecto/material surgió.
 */
import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';

export type TipoEvento = 'project_started' | 'turn' | 'list_generated' | 'list_confirmed' | 'material_listed' | 'provider_impression' | 'provider_click';

const SID = /^[A-Za-z0-9_-]{8,64}$/;
/** Id de sesión que manda el navegador (el mismo de VetasAnalytics); si falta o es inválido, uno anónimo. */
export const sidValido = (v: unknown, respaldo: string): string => (typeof v === 'string' && SID.test(v) ? v : respaldo.slice(0, 64));

let avisado = false;
const sinTablas = (error: unknown) => {
  if (!avisado) {
    avisado = true;
    console.error('VETAS IA analítica: no se pudo registrar (¿falta correr sql/create_vetas_ia_analytics.sql?):', error instanceof Error ? error.message : error);
  }
};

interface Evento {
  tipo: TipoEvento;
  sid: string;
  providerId?: number | null;
  meta?: Record<string, unknown> | null;
}

export const registrar = async (eventos: Evento[]): Promise<void> => {
  if (eventos.length === 0) return;
  try {
    const filas = eventos.map((_, i) => `(:t${i}, :s${i}, :p${i}, :m${i})`).join(', ');
    const replacements: Record<string, unknown> = {};
    eventos.forEach((e, i) => {
      replacements[`t${i}`] = e.tipo;
      replacements[`s${i}`] = e.sid;
      replacements[`p${i}`] = e.providerId ?? null;
      replacements[`m${i}`] = e.meta ? JSON.stringify(e.meta) : null;
    });
    await sequelize.query(`INSERT INTO IA_EVENTS (event_type, session_id, provider_id, meta) VALUES ${filas}`, { replacements });
  } catch (error) {
    sinTablas(error);
  }
};

const normalizar = (s: string): string =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 200);

/** Materiales para los que VETAS no tiene ningún proveedor: una fila por (día, texto), con contador. */
export const registrarSinProveedor = async (busquedas: string[], lang: string): Promise<void> => {
  try {
    for (const b of new Set(busquedas.map(normalizar).filter(Boolean))) {
      await sequelize.query(
        `INSERT INTO IA_UNMET_NEEDS (\`day\`, requirement_code, query_text, lang) VALUES (CURDATE(), 'free_text', :q, :lang)
         ON DUPLICATE KEY UPDATE \`count\` = \`count\` + 1, last_seen = NOW()`,
        { replacements: { q: b, lang } }
      );
    }
  } catch (error) {
    sinTablas(error);
  }
};

// ------------------------------------------------------------------ reporte para el panel de administración

export interface ResumenVetasIa {
  dias: number;
  totales: { usuarios: number; conversaciones: number; mensajes: number; listas: number; confirmadas: number; proveedoresMostrados: number; clics: number };
  porDia: { fecha: string; conversaciones: number; listas: number; clics: number }[];
  proyectos: { nombre: string; cantidad: number }[];
  materiales: { nombre: string; veces: number; sinProveedor: number }[];
  sinProveedor: { nombre: string; cantidad: number }[];
  proveedores: { id: number; empresa: string; mostrado: number; clics: number }[];
}

const TOP = 15;

export const resumen = async (dias: number): Promise<ResumenVetasIa> => {
  const desde = new Date(Date.now() - dias * 86_400_000).toISOString().slice(0, 19).replace('T', ' ');
  const p = { desde };
  const consulta = <T extends object>(sql: string) => sequelize.query<T>(sql, { replacements: p, type: QueryTypes.SELECT });

  const [tot] = await consulta<Record<string, number | string | null>>(
    `SELECT COUNT(DISTINCT JSON_EXTRACT(meta, '$.uid')) AS usuarios, SUM(event_type='project_started') AS conversaciones, SUM(event_type='turn') AS mensajes,
            SUM(event_type='list_generated') AS listas, SUM(event_type='list_confirmed') AS confirmadas, SUM(event_type='provider_impression') AS impresiones,
            SUM(event_type='provider_click') AS clics
     FROM IA_EVENTS WHERE created_at >= :desde`
  );
  const n = (v: unknown) => Number(v ?? 0);

  const porDia = await consulta<{ f: string; c: number; l: number; k: number }>(
    `SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS f, SUM(event_type='project_started') AS c,
            SUM(event_type='list_generated') AS l, SUM(event_type='provider_click') AS k
     FROM IA_EVENTS WHERE created_at >= :desde GROUP BY f ORDER BY f`
  );

  const proyectos = await consulta<{ nombre: string; cantidad: number }>(
    `SELECT LOWER(JSON_UNQUOTE(JSON_EXTRACT(meta, '$.proyecto'))) AS nombre, COUNT(*) AS cantidad
     FROM IA_EVENTS WHERE event_type = 'project_started' AND created_at >= :desde
       AND JSON_UNQUOTE(JSON_EXTRACT(meta, '$.proyecto')) IS NOT NULL AND JSON_UNQUOTE(JSON_EXTRACT(meta, '$.proyecto')) <> ''
     GROUP BY nombre ORDER BY cantidad DESC LIMIT ${TOP}`
  );

  // Un evento por material de cada lista (meta.material = palabra de búsqueda, meta.proveedores = cuántos se encontraron)
  const materiales = await consulta<{ nombre: string; veces: number; sin: number }>(
    `SELECT LOWER(JSON_UNQUOTE(JSON_EXTRACT(meta, '$.material'))) AS nombre, COUNT(*) AS veces,
            SUM(CAST(JSON_EXTRACT(meta, '$.proveedores') AS UNSIGNED) = 0) AS sin
     FROM IA_EVENTS WHERE event_type = 'material_listed' AND created_at >= :desde
     GROUP BY nombre ORDER BY veces DESC LIMIT ${TOP}`
  );
  const sin = await consulta<{ nombre: string; cantidad: number }>(
    `SELECT query_text AS nombre, SUM(\`count\`) AS cantidad FROM IA_UNMET_NEEDS WHERE \`day\` >= DATE(:desde)
     GROUP BY query_text ORDER BY cantidad DESC LIMIT ${TOP}`
  );

  const proveedores = await consulta<{ id: number; empresa: string | null; mostrado: number; clics: number }>(
    `SELECT E.provider_id AS id, U.EMPRESA AS empresa, SUM(E.event_type='provider_impression') AS mostrado,
            SUM(E.event_type='provider_click') AS clics
     FROM IA_EVENTS E LEFT JOIN USUARIOS U ON U.ID = E.provider_id
     WHERE E.provider_id IS NOT NULL AND E.created_at >= :desde
     GROUP BY E.provider_id, U.EMPRESA ORDER BY clics DESC, mostrado DESC LIMIT ${TOP}`
  );

  return {
    dias,
    totales: { usuarios: n(tot?.usuarios), conversaciones: n(tot?.conversaciones), mensajes: n(tot?.mensajes), listas: n(tot?.listas), confirmadas: n(tot?.confirmadas), proveedoresMostrados: n(tot?.impresiones), clics: n(tot?.clics) },
    porDia: porDia.map((r) => ({ fecha: r.f, conversaciones: n(r.c), listas: n(r.l), clics: n(r.k) })),
    proyectos: proyectos.map((r) => ({ nombre: r.nombre, cantidad: n(r.cantidad) })),
    materiales: materiales.map((r) => ({ nombre: r.nombre, veces: n(r.veces), sinProveedor: n(r.sin) })),
    sinProveedor: sin.map((r) => ({ nombre: r.nombre, cantidad: n(r.cantidad) })),
    proveedores: proveedores.map((r) => ({ id: r.id, empresa: String(r.empresa ?? `#${r.id}`).trim(), mostrado: n(r.mostrado), clics: n(r.clics) })),
  };
};
