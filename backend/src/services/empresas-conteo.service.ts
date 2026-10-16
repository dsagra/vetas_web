/**
 * Estadísticas de las páginas de empresas. Escribe en las mismas tablas y con el mismo formato que empresa.cgi /
 * contador.cgi, porque de ahí leen los reportes de los anunciantes:
 *   CONTA_CLIENTES               una fila por empresa y día, con un contador por acción
 *   CLIENTES_CONTADOR            un registro por cada acción
 *   CLIENTES_ESTADISTICAS        un registro por visita
 *   CONTA_CLIENTES_HTTP_REFERER  origen de cada visita
 *   EMAILS_ENV_CLICK / PROMOCION clics desde un newsletter / promoción
 */
import dns from 'dns';
import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import { esBot } from '../utils/request';
import { existeEmpresa } from './empresas.service';

/** Columnas de CONTA_CLIENTES que son contadores. La acción viene del enlace, así que solo se aceptan estas. */
export const ACCIONES = [
  'BANNERS_EXPO', 'BANNERS_CLICKS', 'VISITAS', 'REVISTA_CLICKS', 'BUSCADOR_CLICKS', 'GUIA_CLICKS', 'EMAIL_CLICKS',
  'EMAIL', 'WEB', 'SUBDOMINIO', 'PDF', 'DIRDECO', 'FACEBOOK', 'LOGO_CLICKS', 'VIDEO_CLICKS', 'AVISO_CLICKS', 'QR',
] as const;
export type Accion = (typeof ACCIONES)[number];

export const aAccion = (v: unknown): Accion | null => {
  const s = String(v ?? '').trim().toUpperCase();
  return (ACCIONES as readonly string[]).includes(s) ? (s as Accion) : null;
};

export interface ContextoVisita {
  ip: string;
  userAgent: string;
  idioma: string;
  host: string;
}

const recorte = (v: unknown, max: number) => String(v ?? '').slice(0, max);

/** Suma 1 a la acción del día (o crea la fila del día) y deja el registro en CLIENTES_CONTADOR. */
export const registrarAccion = async (idEmpresa: number, accion: Accion, ctx: ContextoVisita): Promise<void> => {
  const [, filas] = await sequelize.query(
    `UPDATE CONTA_CLIENTES SET ${accion} = ${accion} + 1 WHERE ID_CLIENTE = :id AND FECHA = CURDATE() ORDER BY ID LIMIT 1`,
    { replacements: { id: idEmpresa }, type: QueryTypes.UPDATE }
  );
  if (!(filas > 0)) {
    // Se completan todas las columnas: varias son NOT NULL sin valor por defecto
    const ceros = Object.fromEntries(ACCIONES.map((a) => [a, 0])) as Record<Accion, number>;
    ceros[accion] = 1;
    const cols = ACCIONES.join(', ');
    const vals = ACCIONES.map((a) => `:${a}`).join(', ');
    await sequelize.query(`INSERT INTO CONTA_CLIENTES (FECHA, ID_CLIENTE, ${cols}) VALUES (CURDATE(), :id, ${vals})`, {
      replacements: { id: idEmpresa, ...ceros },
      type: QueryTypes.INSERT,
    });
  }
  await sequelize.query(
    `INSERT INTO CLIENTES_CONTADOR (ID_CLIENTE, FECHA, ACTIVIDAD, ID_USER, IDIOMA, TIMEZONE, HTTP_USER_AGENT, REMOTE_ADDR)
     VALUES (:id, NOW(), :accion, '9999', :idioma, '', :ua, :ip)`,
    { replacements: { id: idEmpresa, accion, idioma: recorte(ctx.idioma, 2), ua: recorte(ctx.userAgent, 500), ip: recorte(ctx.ip, 100) }, type: QueryTypes.INSERT }
  );
};

const hostDe = async (ip: string): Promise<string> => {
  try {
    const nombres = await Promise.race([
      dns.promises.reverse(ip),
      new Promise<string[]>((_, rechazar) => setTimeout(() => rechazar(new Error('timeout')), 800).unref()),
    ]);
    return nombres[0] ?? '';
  } catch {
    return '';
  }
};

export interface OpcionesVisita {
  /** Acción que trae el enlace (c=REVISTA_CLICKS, BUSCADOR_CLICKS...) */
  accion: Accion | null;
  referer: string;
  promocion: number | null;
  /** Clic desde un newsletter (inf=1&email=...&emailemp=...) */
  newsletter: { email: string; empresa: string } | null;
}

/**
 * Cuenta una visita a la página de la empresa. Ignora robots y empresas que no existen.
 * Devuelve true si se registró.
 */
export const registrarVisita = async (idEmpresa: number, ctx: ContextoVisita, op: OpcionesVisita): Promise<boolean> => {
  if (esBot(ctx.userAgent) || !(await existeEmpresa(idEmpresa))) return false;

  if (op.accion && op.accion !== 'VISITAS') await registrarAccion(idEmpresa, op.accion, ctx);
  await registrarAccion(idEmpresa, 'VISITAS', ctx);

  const host = await hostDe(ctx.ip);
  await sequelize.query(
    `INSERT INTO CONTA_CLIENTES_HTTP_REFERER (CLIENTE, HTTP_REFERER, FECHA, REMOTE_ADDR, HTTP_USER_AGENT, HTTP_HOST, REMOTE_HOST, REMOTE_USER, HOST)
     VALUES (:id, :referer, NOW(), :ip, :ua, :hostHttp, :host, '', :host)`,
    {
      replacements: { id: idEmpresa, referer: recorte(op.referer, 2000), ip: recorte(ctx.ip, 200), ua: recorte(ctx.userAgent, 200), hostHttp: recorte(ctx.host, 200), host: recorte(host, 200) },
      type: QueryTypes.INSERT,
    }
  );
  await sequelize.query(
    `INSERT INTO CLIENTES_ESTADISTICAS (CLIENTE, FECHA, ACTIVIDAD, ID_USER, IDIOMA, TIMEZONE, HTTP_USER_AGENT, REMOTE_ADDR)
     VALUES (:id, NOW(), 'VISITA', 0, :idioma, '', :ua, :ip)`,
    { replacements: { id: idEmpresa, idioma: recorte(ctx.idioma, 2), ua: recorte(ctx.userAgent, 500), ip: recorte(ctx.ip, 100) }, type: QueryTypes.INSERT }
  );

  if (op.promocion !== null) {
    await sequelize.query('UPDATE PROMOCION SET FECHA = NOW() WHERE ID = :p', { replacements: { p: op.promocion }, type: QueryTypes.UPDATE });
  }
  if (op.newsletter) {
    await sequelize.query(
      'INSERT INTO EMAILS_ENV_CLICK (FECHA, EMPRESA_EMAIL, EMPRESA, EMAIL_ENVIADO) VALUES (NOW(), :email, :empresa, :id)',
      { replacements: { email: recorte(op.newsletter.email, 100), empresa: recorte(op.newsletter.empresa, 200), id: idEmpresa }, type: QueryTypes.INSERT }
    );
  }
  return true;
};

/** Clic al sitio web de la empresa (el visitante ya está siendo redirigido). Ignora robots. */
export const registrarClicWeb = async (idEmpresa: number, ctx: ContextoVisita): Promise<void> => {
  if (esBot(ctx.userAgent)) return;
  await registrarAccion(idEmpresa, 'WEB', ctx);
};
