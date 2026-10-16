/**
 * "Ingresar con Google" para visitantes del sitio (no confundir con anunciantes-auth.service.ts, que es
 * el login del panel de empresas). Se usa el flujo de Google Identity Services: el botón de Google en el
 * frontend entrega un ID token (JWT firmado por Google) directo al navegador, que lo manda tal cual a
 * /api/auth/google — acá solo hace falta VERIFICARLO (google-auth-library valida la firma contra las
 * claves públicas de Google y que el "audience" sea nuestro Client ID), nunca hay contraseña ni secreto
 * de cliente de por medio.
 *
 * Por ahora la cuenta no desbloquea ninguna función: es la base (alta + sesión) para lo que se agregue
 * después.
 */
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import config from '../config/config';
import { asegurarSuscripcion, type LangSuscripcion } from './suscripcion.service';

const SESION_DURACION = '30d';

export interface SesionUsuario {
  id: number;
  email: string;
  nombre: string | null;
  foto: string | null;
}

interface UsuarioRow {
  ID: number;
  EMAIL: string;
  NOMBRE: string | null;
  FOTO: string | null;
}

const limpio = (v: unknown, max = 255): string => String(v ?? '').trim().slice(0, max);

const secretoOMuere = (): string => {
  if (!config.jwtSecret) throw new Error('Falta JWT_SECRET: el login de usuarios no puede firmar sesiones');
  return config.jwtSecret;
};

let cliente: OAuth2Client | null = null;
const clienteGoogle = (): OAuth2Client | null => {
  if (!config.googleClientId) return null;
  if (!cliente) cliente = new OAuth2Client(config.googleClientId);
  return cliente;
};

export type ResultadoLoginGoogle =
  | { ok: true; sesion: SesionUsuario; nuevo: boolean }
  | { ok: false; codigo: 'no-configurado' | 'token-invalido'; mensaje: string };

/** Verifica el ID token de Google, y da de alta la cuenta si es la primera vez (o actualiza nombre/foto/
 *  último login si ya existía). El GOOGLE_ID ("sub") es el identificador estable: el email de Google
 *  técnicamente puede cambiar de dueño con el tiempo, el sub no.
 *
 *  Quien se registra con Google queda suscripto al newsletter de una: ya mostramos "vas a poder recibir
 *  contenido" como gancho para crear la cuenta, así que tiene que ser real. Si el alta en SUSCRIPTORES
 *  falla por lo que sea, no debe tirar abajo el login — se loguea y listo, la cuenta se crea igual. */
export const iniciarSesionConGoogle = async (idToken: string, lang: LangSuscripcion, ip: string): Promise<ResultadoLoginGoogle> => {
  const google = clienteGoogle();
  if (!google || !config.googleClientId) {
    return { ok: false, codigo: 'no-configurado', mensaje: 'El login con Google no está disponible' };
  }
  if (!idToken) return { ok: false, codigo: 'token-invalido', mensaje: 'Falta el token de Google' };

  let payload;
  try {
    const ticket = await google.verifyIdToken({ idToken, audience: config.googleClientId });
    payload = ticket.getPayload();
  } catch {
    return { ok: false, codigo: 'token-invalido', mensaje: 'No pudimos verificar el login de Google' };
  }
  if (!payload?.sub || !payload.email) {
    return { ok: false, codigo: 'token-invalido', mensaje: 'No pudimos verificar el login de Google' };
  }

  const googleId = payload.sub;
  const email = limpio(payload.email).toLowerCase();
  const nombre = payload.name ? limpio(payload.name) : null;
  const foto = payload.picture ? limpio(payload.picture, 500) : null;

  const [existente] = await sequelize.query<UsuarioRow>(
    // Si un admin le dio acceso por email antes de que entrara por primera vez, existe una fila con
    // GOOGLE_ID provisorio ('pendiente:<md5 del email>', ver admin-panel.service.ts): se la adopta acá en vez de
    // crear una cuenta duplicada.
    `SELECT ID, EMAIL, NOMBRE, FOTO FROM SITIO_USUARIOS WHERE GOOGLE_ID = :googleId OR GOOGLE_ID = CONCAT('pendiente:', MD5(:email))
     ORDER BY (GOOGLE_ID = :googleId) DESC LIMIT 1`,
    { replacements: { googleId, email }, type: QueryTypes.SELECT }
  );

  // Nunca interrumpe el login: ya se verificó el token de Google, lo que importa es dejar la sesión
  // andando. Si el newsletter no se pudo dar de alta, se loguea y listo.
  const suscribir = () =>
    asegurarSuscripcion({ email, nombre: nombre ?? '', web: '', idioma: lang }, ip).catch((error) =>
      console.error('No se pudo suscribir al newsletter desde el login de Google:', error)
    );

  if (existente) {
    await sequelize.query(
      'UPDATE SITIO_USUARIOS SET GOOGLE_ID = :googleId, EMAIL = :email, NOMBRE = :nombre, FOTO = :foto, ULTIMO_LOGIN = NOW() WHERE ID = :id',
      { replacements: { id: existente.ID, googleId, email, nombre, foto }, type: QueryTypes.UPDATE }
    );
    await suscribir();
    return { ok: true, sesion: { id: existente.ID, email, nombre, foto }, nuevo: false };
  }

  const [id] = (await sequelize.query(
    `INSERT INTO SITIO_USUARIOS (GOOGLE_ID, EMAIL, NOMBRE, FOTO, IDIOMA, FECHA_ALTA, ULTIMO_LOGIN) VALUES (:googleId, :email, :nombre, :foto, :lang, NOW(), NOW())`,
    { replacements: { googleId, email, nombre, foto, lang }, type: QueryTypes.INSERT }
  )) as [number, number];
  await suscribir();

  return { ok: true, sesion: { id, email, nombre, foto }, nuevo: true };
};

export const firmarSesion = (sesion: SesionUsuario): string =>
  jwt.sign(sesion, secretoOMuere(), { expiresIn: SESION_DURACION });

/** null si el token no existe, está vencido o fue firmado con otra clave. Nunca tira. */
export const leerSesion = (token: string | undefined): SesionUsuario | null => {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, secretoOMuere());
    if (typeof payload === 'object' && typeof payload.id === 'number' && typeof payload.email === 'string') {
      return { id: payload.id, email: payload.email, nombre: payload.nombre ?? null, foto: payload.foto ?? null };
    }
    return null;
  } catch {
    return null;
  }
};
