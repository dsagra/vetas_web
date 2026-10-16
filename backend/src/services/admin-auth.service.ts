/**
 * Sesión del administrador general del sitio (no confundir con la de anunciantes). No hay tabla de
 * admins: la contraseña de ingreso ES la ADMIN_API_KEY que ya protege /api/analytics/reports y
 * /api/admin/*, así que no hay un secreto nuevo para configurar ni para filtrar. Tras validarla se emite
 * un JWT en cookie httpOnly (misma JWT_SECRET) para que el navegador no tenga que guardar la clave.
 */
import { timingSafeEqual } from 'crypto';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import config from '../config/config';

const SESION_DURACION = '12h';

export interface SesionAdmin {
  rol: 'admin';
  /** Presente cuando entró con su cuenta de Google (SITIO_USUARIOS.ID); ausente si entró con la clave. */
  uid?: number;
}

const iguales = (a: string, b: string): boolean => {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
};

export const verificarClaveAdmin = (clave: string): boolean => !!config.adminApiKey && iguales(clave, config.adminApiKey);

export const firmarSesionAdmin = (uid?: number): string => {
  if (!config.jwtSecret) throw new Error('Falta JWT_SECRET: no se puede firmar la sesión de administrador');
  return jwt.sign(uid ? { rol: 'admin', uid } : { rol: 'admin' }, config.jwtSecret, { expiresIn: SESION_DURACION });
};

/** null si falta, venció o es de otra clave. Nunca tira. */
export const leerSesionAdmin = (token: string | undefined): SesionAdmin | null => {
  if (!token || !config.jwtSecret) return null;
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    if (typeof payload !== 'object' || payload.rol !== 'admin') return null;
    return typeof payload.uid === 'number' ? { rol: 'admin', uid: payload.uid } : { rol: 'admin' };
  } catch {
    return null;
  }
};

/** La sesión firmada alcanza para quien entró con la clave. Quien entró con Google se vuelve a chequear
 *  contra la base en cada pedido: así, al quitarle el acceso desde el panel, se queda afuera al instante
 *  y no recién cuando vence la cookie (12 h). */
export const sesionAdminVigente = async (token: string | undefined): Promise<SesionAdmin | null> => {
  const sesion = leerSesionAdmin(token);
  if (!sesion) return null;
  if (sesion.uid === undefined) return sesion;
  const [fila] = await sequelize.query<{ ID: number }>('SELECT ID FROM SITIO_USUARIOS WHERE ID = :uid AND ES_ADMIN = 1', {
    replacements: { uid: sesion.uid },
    type: QueryTypes.SELECT,
  });
  return fila ? sesion : null;
};

export type ResultadoGoogleAdmin =
  | { ok: true; uid: number }
  | { ok: false; codigo: 'no-configurado' | 'token-invalido' | 'sin-acceso'; mensaje: string };

let clienteGoogle: OAuth2Client | null = null;

/** Verifica el ID token de Google y devuelve el usuario SOLO si es admin. A diferencia del login público
 *  (usuario-auth.service.ts) no da de alta la cuenta ni suscribe al newsletter: entrar al panel no tiene
 *  que dejar rastros en SITIO_USUARIOS/SUSCRIPTORES de gente que probó con otro Google. El email tiene que
 *  venir verificado por Google. */
export const iniciarSesionAdminConGoogle = async (idToken: string): Promise<ResultadoGoogleAdmin> => {
  if (!config.googleClientId) return { ok: false, codigo: 'no-configurado', mensaje: 'El login con Google no está disponible' };
  clienteGoogle ??= new OAuth2Client(config.googleClientId);

  let payload;
  try {
    payload = (await clienteGoogle.verifyIdToken({ idToken, audience: config.googleClientId })).getPayload();
  } catch {
    return { ok: false, codigo: 'token-invalido', mensaje: 'No pudimos verificar el login de Google' };
  }
  if (!payload?.sub || !payload.email || !payload.email_verified) {
    return { ok: false, codigo: 'token-invalido', mensaje: 'No pudimos verificar el login de Google' };
  }

  const email = payload.email.trim().toLowerCase();
  const [fila] = await sequelize.query<{ ID: number }>(
    'SELECT ID FROM SITIO_USUARIOS WHERE ES_ADMIN = 1 AND (GOOGLE_ID = :sub OR LOWER(EMAIL) = :email) LIMIT 1',
    { replacements: { sub: payload.sub, email }, type: QueryTypes.SELECT }
  );
  if (!fila) return { ok: false, codigo: 'sin-acceso', mensaje: 'Esa cuenta de Google no tiene acceso a la administración' };
  return { ok: true, uid: fila.ID };
};
