/**
 * Registro de actividad de los anunciantes en su panel (tabla ANUNCIANTES_ACTIVIDAD): quién cambió qué y
 * cuándo ("Perfiles Led cambió su teléfono", "Tudanca subió una foto"). Lo escribe el middleware
 * registrarActividad (middlewares/anuncianteActividad.ts) y lo lee el panel de administración.
 *
 * Registrar NUNCA debe romper la acción del cliente: todo error acá se traga y se manda a la consola.
 */
import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';

export interface Cambio {
  campo: string;
  antes: string;
  despues: string;
}

export interface EntradaActividad {
  clientId: number;
  empresa: string;
  accion: string;
  descripcion: string;
  cambios?: Cambio[];
  porAdmin: boolean;
  ip: string;
}

let tablaLista: Promise<void> | null = null;
const asegurarTabla = (): Promise<void> => {
  if (!tablaLista) {
    tablaLista = sequelize
      .query(
        `CREATE TABLE IF NOT EXISTS ANUNCIANTES_ACTIVIDAD (
          id BIGINT AUTO_INCREMENT PRIMARY KEY,
          client_id INT NOT NULL,
          empresa VARCHAR(150) NOT NULL DEFAULT '',
          accion VARCHAR(40) NOT NULL,
          descripcion VARCHAR(500) NOT NULL,
          cambios TEXT NULL,
          por_admin TINYINT(1) NOT NULL DEFAULT 0,
          ip VARCHAR(45) NULL,
          creado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_actividad_creado (creado),
          INDEX idx_actividad_cliente (client_id, creado)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
      )
      .then(() => undefined)
      .catch((e) => {
        tablaLista = null; // reintenta la próxima vez
        throw e;
      });
  }
  return tablaLista;
};

export const registrarActividad = async (e: EntradaActividad): Promise<void> => {
  try {
    await asegurarTabla();
    await sequelize.query(
      `INSERT INTO ANUNCIANTES_ACTIVIDAD (client_id, empresa, accion, descripcion, cambios, por_admin, ip)
       VALUES (:clientId, :empresa, :accion, :descripcion, :cambios, :porAdmin, :ip)`,
      {
        replacements: {
          clientId: e.clientId,
          empresa: e.empresa.slice(0, 150),
          accion: e.accion.slice(0, 40),
          descripcion: e.descripcion.slice(0, 500),
          cambios: e.cambios?.length ? JSON.stringify(e.cambios) : null,
          porAdmin: e.porAdmin ? 1 : 0,
          ip: e.ip.slice(0, 45),
        },
        type: QueryTypes.INSERT,
      }
    );
  } catch (error) {
    console.error('[actividad] no se pudo registrar:', error);
  }
};

export interface FilaActividad {
  id: number;
  clientId: number;
  empresa: string;
  accion: string;
  descripcion: string;
  cambios: Cambio[];
  porAdmin: boolean;
  fecha: string;
}

export const listarActividad = async (
  q: string,
  clientId: number | null,
  incluirAdmin: boolean,
  limit: number,
  offset: number
): Promise<{ items: FilaActividad[]; total: number }> => {
  await asegurarTabla();
  const where: string[] = [];
  const replacements: Record<string, unknown> = { limit, offset };
  if (clientId) {
    where.push('client_id = :clientId');
    replacements.clientId = clientId;
  }
  if (q) {
    where.push('(empresa LIKE :q OR descripcion LIKE :q OR cambios LIKE :q)');
    replacements.q = `%${q}%`;
  }
  if (!incluirAdmin) where.push('por_admin = 0');
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const [{ total }] = await sequelize.query<{ total: number }>(
    `SELECT COUNT(*) AS total FROM ANUNCIANTES_ACTIVIDAD ${w}`,
    { replacements, type: QueryTypes.SELECT }
  );
  const filas = await sequelize.query<any>(
    `SELECT id, client_id, empresa, accion, descripcion, cambios, por_admin,
            DATE_FORMAT(creado, '%Y-%m-%d %H:%i') AS fecha
       FROM ANUNCIANTES_ACTIVIDAD ${w} ORDER BY id DESC LIMIT :limit OFFSET :offset`,
    { replacements, type: QueryTypes.SELECT }
  );
  return {
    total: Number(total),
    items: filas.map((f: any) => {
      let cambios: Cambio[] = [];
      try {
        cambios = f.cambios ? JSON.parse(f.cambios) : [];
      } catch {
        /* texto corrupto: se ignora */
      }
      return {
        id: Number(f.id),
        clientId: Number(f.client_id),
        empresa: f.empresa,
        accion: f.accion,
        descripcion: f.descripcion,
        cambios,
        porAdmin: !!f.por_admin,
        fecha: f.fecha,
      };
    }),
  };
};
