/**
 * Suscripción al newsletter (suscripcion.cgi, migrado). Guarda en SUSCRIPTORES.
 *
 * A diferencia del .cgi viejo: el reCAPTCHA ahí estaba deshabilitado (clave placeholder nunca
 * configurada) — acá se verifica de verdad, reusando el mismo mecanismo que ya usan el contacto y la
 * consulta de empresa (consultas.service.ts). También el .cgi viejo no reactivaba una baja: el email es
 * UNIQUE en la tabla, así que re-suscribirse después de darse de baja fallaba silenciosamente (INSERT
 * duplicado). Acá se detecta y se reactiva la fila existente en vez de intentar un INSERT nuevo.
 *
 * TODO: cuando esté la cuenta de Brevo, acá es donde se hace el push del contacto a Brevo (alta y
 * reactivación) — por ahora solo queda en SUSCRIPTORES, que es la fuente de verdad.
 */
import { randomBytes } from 'crypto';
import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import { verificarCaptcha } from './consultas.service';

export type LangSuscripcion = 'es' | 'en' | 'br';

export interface Suscripcion {
  email: string;
  nombre: string;
  web: string;
  idioma: LangSuscripcion;
  token: string;
}

export type ResultadoSuscripcion =
  | { ok: true; yaEstaba: boolean }
  | { ok: false; codigo: 'invalida' | 'captcha' | 'no-configurado' | 'servicio'; mensaje: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const texto = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);

/** Normaliza una URL de sitio web, igual de permisivo que el <input type="url"> que reemplaza — si no
 *  tiene esquema, se le agrega https://; si ni así es una URL válida, se descarta en vez de rechazar
 *  toda la suscripción por un campo opcional. */
const normalizarWeb = (raw: unknown): string => {
  let v = texto(raw, 255);
  if (!v) return '';
  if (!/^https?:\/\//i.test(v)) v = `https://${v.replace(/^\/+/, '')}`;
  try {
    return new URL(v).toString().slice(0, 255);
  } catch {
    return '';
  }
};

export const normalizarSuscripcion = (raw: Partial<Suscripcion>): Omit<Suscripcion, 'token'> | null => {
  const idiomaRaw = texto(raw.idioma, 2);
  const email = texto(raw.email, 255).toLowerCase();
  if (!EMAIL.test(email)) return null;
  return {
    email,
    nombre: texto(raw.nombre, 255),
    web: normalizarWeb(raw.web),
    idioma: idiomaRaw === 'en' || idiomaRaw === 'br' ? idiomaRaw : 'es',
  };
};

/** La parte de "dar de alta/reactivar en SUSCRIPTORES" sola, sin el reCAPTCHA — para cuando quien llama
 *  ya verificó por otro lado que es una persona real (ej.: usuario-auth.service.ts, que ya pasó por un
 *  login de Google válido; pedirle además un captcha ahí no tendría sentido). */
export const asegurarSuscripcion = async (datos: Omit<Suscripcion, 'token'>, ip: string): Promise<ResultadoSuscripcion> => {
  const [existente] = await sequelize.query<{ ID: number; ACTIVO: number | null }>(
    'SELECT ID, ACTIVO FROM SUSCRIPTORES WHERE EMAIL = :email LIMIT 1',
    { replacements: { email: datos.email }, type: QueryTypes.SELECT }
  );

  if (existente && Number(existente.ACTIVO) === 1) {
    return { ok: true, yaEstaba: true };
  }

  if (existente) {
    // Ya existía pero estaba dado de baja: se reactiva la misma fila (conserva el TOKEN de baja).
    await sequelize.query(
      'UPDATE SUSCRIPTORES SET NOMBRE = :nombre, WEB = :web, IDIOMA = :idioma, ACTIVO = 1, FECHA = NOW(), IP = :ip WHERE ID = :id',
      { replacements: { ...datos, ip, id: existente.ID }, type: QueryTypes.UPDATE }
    );
    return { ok: true, yaEstaba: false };
  }

  const token = randomBytes(24).toString('hex');
  await sequelize.query(
    'INSERT INTO SUSCRIPTORES (EMAIL, NOMBRE, WEB, IDIOMA, FECHA, ACTIVO, IP, TOKEN) VALUES (:email, :nombre, :web, :idioma, NOW(), 1, :ip, :token)',
    { replacements: { ...datos, ip, token }, type: QueryTypes.INSERT }
  );
  return { ok: true, yaEstaba: false };
};

export const suscribir = async (raw: Partial<Suscripcion> & { token?: string }, ip: string): Promise<ResultadoSuscripcion> => {
  const datos = normalizarSuscripcion(raw);
  if (!datos) return { ok: false, codigo: 'invalida', mensaje: 'Email inválido' };

  const captcha = await verificarCaptcha(texto(raw.token, 4000), ip);
  if (captcha === 'no-configurado') return { ok: false, codigo: 'no-configurado', mensaje: 'Formulario no disponible' };
  if (captcha === 'servicio') return { ok: false, codigo: 'servicio', mensaje: 'No se pudo verificar reCAPTCHA' };
  if (captcha !== 'ok') return { ok: false, codigo: 'captcha', mensaje: 'Verificación reCAPTCHA no superada' };

  return asegurarSuscripcion(datos, ip);
};

/** Baja por el token que recibió en el mail (o que ya tenía desde que se suscribió, para la página de
 *  gestión). true si encontró y dio de baja una suscripción activa. */
export const darDeBaja = async (token: string): Promise<boolean> => {
  const t = texto(token, 64);
  if (!t) return false;
  const [, filasAfectadas] = await sequelize.query('UPDATE SUSCRIPTORES SET ACTIVO = 0 WHERE TOKEN = :token AND ACTIVO = 1', {
    replacements: { token: t },
    type: QueryTypes.UPDATE,
  });
  return filasAfectadas > 0;
};
