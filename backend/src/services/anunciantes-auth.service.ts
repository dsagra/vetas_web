/**
 * Login del panel de anunciantes (empresas de USUARIOS, no confundir con el admin del sitio).
 *
 * No hay ningún sistema de login para clientes reutilizable del sitio viejo (menu.cgi tenía un login.cgi
 * referenciado pero comentado como "deshabilitado, no funciona", y ese archivo ni siquiera existe). Se
 * arma desde cero: usuario y contraseña fijos, asignados a mano por un admin (POST /api/anunciantes/:id/password,
 * protegido con la misma ADMIN_API_KEY que ya usa /api/analytics/reports) — no hay registro propio ni
 * recuperación de contraseña por mail todavía.
 *
 * La contraseña vive en USUARIOS.PASSWORD_HASH (columna nueva, nullable: NULL = todavía no tiene acceso
 * al panel). El identificador de login es USUARIOS.EMAIL.
 */
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import config from '../config/config';

const SALT_ROUNDS = 10;
const SESION_DURACION = '7d';

export interface SesionAnunciante {
  id: number;
  empresa: string;
}

interface UsuarioAuthRow {
  ID: number;
  EMPRESA: string | null;
  PASSWORD_HASH: string | null;
}

const limpio = (v: unknown): string => String(v ?? '').trim();

const secretoOMuere = (): string => {
  if (!config.jwtSecret) throw new Error('Falta JWT_SECRET: el panel de anunciantes no puede firmar sesiones');
  return config.jwtSecret;
};

/** Valida email + contraseña contra USUARIOS. null si no coincide o el cliente no tiene panel habilitado. */
export const verificarLogin = async (email: string, password: string): Promise<SesionAnunciante | null> => {
  const correo = limpio(email).toLowerCase();
  if (!correo || !password) return null;

  const [fila] = await sequelize.query<UsuarioAuthRow>(
    'SELECT ID, EMPRESA, PASSWORD_HASH FROM USUARIOS WHERE LOWER(EMAIL) = :correo LIMIT 1',
    { replacements: { correo }, type: QueryTypes.SELECT }
  );
  if (!fila || !fila.PASSWORD_HASH) return null;

  const ok = await bcrypt.compare(password, fila.PASSWORD_HASH);
  if (!ok) return null;

  return { id: fila.ID, empresa: limpio(fila.EMPRESA) };
};

/** Admin: asigna/reemplaza la contraseña de un cliente (así se "da de alta" el acceso al panel). */
export const establecerPassword = async (clienteId: number, password: string): Promise<boolean> => {
  if (!password || password.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres');
  const hash = await bcrypt.hash(password, SALT_ROUNDS);
  const [, filas] = await sequelize.query('UPDATE USUARIOS SET PASSWORD_HASH = :hash WHERE ID = :id', {
    replacements: { hash, id: clienteId },
    type: QueryTypes.UPDATE,
  });
  return filas > 0;
};

/** El propio cliente cambia su contraseña: exige la actual. 'incorrecta' si no coincide (o si nunca tuvo una). */
export const cambiarPasswordPropia = async (clienteId: number, actual: string, nueva: string): Promise<'ok' | 'incorrecta'> => {
  if (!nueva || nueva.length < 8) throw new Error('La contraseña nueva debe tener al menos 8 caracteres');
  const [fila] = await sequelize.query<{ PASSWORD_HASH: string | null }>('SELECT PASSWORD_HASH FROM USUARIOS WHERE ID = :id', {
    replacements: { id: clienteId },
    type: QueryTypes.SELECT,
  });
  if (!fila?.PASSWORD_HASH || !(await bcrypt.compare(actual, fila.PASSWORD_HASH))) return 'incorrecta';
  await establecerPassword(clienteId, nueva);
  return 'ok';
};

export const firmarSesion = (sesion: SesionAnunciante): string =>
  jwt.sign(sesion, secretoOMuere(), { expiresIn: SESION_DURACION });

/** null si el token no existe, está vencido o fue firmado con otra clave. Nunca tira. */
export const leerSesion = (token: string | undefined): SesionAnunciante | null => {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, secretoOMuere());
    if (typeof payload === 'object' && typeof payload.id === 'number') {
      return { id: payload.id, empresa: limpio(payload.empresa) };
    }
    return null;
  } catch {
    return null;
  }
};
