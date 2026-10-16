/**
 * Control de acceso de VETAS IA (cada turno gasta cuota del modelo):
 *  - reCAPTCHA invisible una sola vez por conversación; el backend lo cambia por una sesión firmada de corta
 *    duración que el chat manda en cada turno (así no se pide un captcha por mensaje).
 *  - Tope diario global de consultas al modelo (si se alcanza, el asistente queda cerrado hasta el día siguiente).
 */
import crypto from 'crypto';
import config from '../config/config';
import { verificarCaptcha } from './consultas.service';

const DURACION_SESION_MS = 2 * 3_600_000;

const enProduccion = () => config.server.env === 'production';

/** Clave para firmar las sesiones. Sin ninguna clave configurada no se pueden emitir. */
const clave = (): string | null => config.jwtSecret ?? config.recaptchaSecret;

/** El captcha es obligatorio salvo en desarrollo sin RECAPTCHA_SECRET (para poder probar en local). */
const captchaObligatorio = () => enProduccion() || !!config.recaptchaSecret;

const firmar = (exp: number, k: string): string => crypto.createHmac('sha256', k).update(`vetas-ia:${exp}`).digest('base64url');

export type ResultadoSesion = { ok: true; sesion: string } | { ok: false; codigo: 'captcha' | 'no-configurado' | 'servicio' };

/** Canjea un token de reCAPTCHA por una sesión de VETAS IA. */
export const abrirSesion = async (token: string, ip: string): Promise<ResultadoSesion> => {
  const k = clave();
  if (captchaObligatorio()) {
    if (!k) return { ok: false, codigo: 'no-configurado' };
    const r = await verificarCaptcha(token, ip);
    if (r === 'no-configurado') return { ok: false, codigo: 'no-configurado' };
    if (r === 'servicio') return { ok: false, codigo: 'servicio' };
    if (r !== 'ok') return { ok: false, codigo: 'captcha' };
  }
  const exp = Date.now() + DURACION_SESION_MS;
  return { ok: true, sesion: `${exp}.${firmar(exp, k ?? 'desarrollo')}` };
};

/** ¿La sesión que manda el chat es una que emitimos nosotros y todavía no venció? */
export const sesionValida = (sesion: unknown): boolean => {
  if (!captchaObligatorio()) return true;
  const k = clave();
  if (!k || typeof sesion !== 'string') return false;
  const [expTxt, firma, ...resto] = sesion.split('.');
  const exp = Number(expTxt);
  if (resto.length > 0 || !firma || !Number.isFinite(exp) || exp < Date.now()) return false;
  const esperada = Buffer.from(firmar(exp, k));
  const recibida = Buffer.from(firma);
  return esperada.length === recibida.length && crypto.timingSafeEqual(esperada, recibida);
};

// Contador del día en memoria: se reinicia con la app (como el limitador por IP). Alcanza como freno de gasto.
let dia = '';
let usadas = 0;

/** Reserva una consulta del tope diario. false = ya se alcanzó el tope de hoy. */
export const reservarConsultaDelDia = (): boolean => {
  const hoy = new Date().toISOString().slice(0, 10);
  if (hoy !== dia) {
    dia = hoy;
    usadas = 0;
  }
  if (usadas >= config.ai.dailyMaxRequests) return false;
  usadas += 1;
  return true;
};
