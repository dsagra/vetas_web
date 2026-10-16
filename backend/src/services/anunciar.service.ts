/**
 * Formulario "Anunciá con nosotros" de la home: a diferencia del contacto general (contacto.service.ts),
 * acá la persona ya aclara si le interesa publicitar en la revista, en la web, o en ambos — así el equipo
 * comercial sabe de entrada qué ofrecerle. Mismo mecanismo que el contacto (reCAPTCHA + honeypot + rate
 * limit), pero guardado en ANUNCIA_LEADS (no en CONSULTA_WEB): son dos públicos distintos.
 */
import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import { verificarCaptcha } from './consultas.service';
import * as mailer from './mailer.service';

export type LangAnunciar = 'es' | 'en' | 'br';
export type Interes = 'revista' | 'web' | 'ambos';

export interface Anuncio {
  nombre: string;
  apellido: string;
  email: string;
  telefono: string;
  empresa: string;
  cargo: string;
  pais: string;
  interes: Interes;
  mensaje: string;
  idioma: LangAnunciar;
  token: string;
}

export type ResultadoAnuncio =
  | { ok: true }
  | { ok: false; codigo: 'invalida' | 'captcha' | 'no-configurado' | 'servicio'; mensaje: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DESTINO = 'dsagra@gmail.com, info@vetas.com';

const texto = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);

const aInteres = (v: unknown): Interes => (v === 'revista' || v === 'web' ? v : 'ambos');

/** Valida y limpia lo que llega del formulario. null si falta algo obligatorio o el email es inválido. */
export const normalizarAnuncio = (raw: Partial<Anuncio>): Anuncio | null => {
  const idiomaRaw = texto(raw.idioma, 2);
  const a: Anuncio = {
    nombre: texto(raw.nombre, 255),
    apellido: texto(raw.apellido, 255),
    email: texto(raw.email, 255),
    telefono: texto(raw.telefono, 50),
    empresa: texto(raw.empresa, 255),
    cargo: texto(raw.cargo, 255),
    pais: texto(raw.pais, 100),
    interes: aInteres(raw.interes),
    mensaje: texto(raw.mensaje, 5000),
    idioma: idiomaRaw === 'en' || idiomaRaw === 'br' ? idiomaRaw : 'es',
    token: texto(raw.token, 4000),
  };
  if (!EMAIL.test(a.email) || !a.nombre || !a.apellido || !a.empresa || !a.cargo || !a.telefono) return null;
  return a;
};

const INTERES_LABEL: Record<Interes, Record<LangAnunciar, string>> = {
  revista: { es: 'Revista', en: 'Magazine', br: 'Revista' },
  web: { es: 'Solo web', en: 'Web only', br: 'Somente web' },
  ambos: { es: 'Revista y web', en: 'Magazine and web', br: 'Revista e web' },
};

const ASUNTOS: Record<LangAnunciar, string> = {
  es: 'Nuevo interesado en anunciar - VETAS.com',
  en: 'New advertising lead - VETAS.com',
  br: 'Novo interessado em anunciar - VETAS.com',
};

const nombreCompleto = (a: Anuncio): string => `${a.nombre} ${a.apellido}`;

const textoMail = (a: Anuncio): string =>
  `${nombreCompleto(a)} (${a.cargo}, ${a.empresa}) está interesado en anunciar en VETAS — ${INTERES_LABEL[a.interes][a.idioma]}.\n\n` +
  (a.mensaje ? `${a.mensaje}\n\n` : '') +
  `Email: ${a.email}\n` +
  `Teléfono: ${a.telefono}\n` +
  (a.pais ? `País: ${a.pais}\n` : '') +
  `Idioma: ${a.idioma}\n`;

const filaDato = (label: string, valor: string): string =>
  `<tr><td style="padding:5px 0;width:100px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#7c8a76;vertical-align:top;">${mailer.escapeHtml(label)}</td>` +
  `<td style="padding:5px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#14281b;">${valor}</td></tr>`;

const htmlMail = (a: Anuncio): string => {
  const datos =
    filaDato('Interés', `<strong>${mailer.escapeHtml(INTERES_LABEL[a.interes][a.idioma])}</strong>`) +
    filaDato('Email', `<a href="mailto:${mailer.escapeHtml(a.email)}" style="color:#14281b;">${mailer.escapeHtml(a.email)}</a>`) +
    filaDato('Empresa', mailer.escapeHtml(a.empresa)) +
    filaDato('Cargo', mailer.escapeHtml(a.cargo)) +
    filaDato('Teléfono', mailer.escapeHtml(a.telefono)) +
    (a.pais ? filaDato('País', mailer.escapeHtml(a.pais)) : '') +
    filaDato('Idioma', a.idioma.toUpperCase());

  const contenido = `
    <p style="margin:0 0 4px;font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:.03em;color:#5fa835;font-weight:700;">NUEVO INTERESADO EN ANUNCIAR</p>
    <h1 style="margin:0 0 20px;font-size:22px;font-weight:600;color:#14281b;">${mailer.escapeHtml(nombreCompleto(a))} quiere anunciar en VETAS</h1>
    ${
      a.mensaje
        ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7faf5;border-radius:8px;margin:0 0 24px;">
      <tr><td style="padding:18px 20px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#14281b;">${mailer.nl2br(mailer.escapeHtml(a.mensaje))}</td></tr>
    </table>`
        : ''
    }
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${datos}</table>`;

  return mailer.layout(contenido, `Podés responder directo a este mail — le va a llegar a ${mailer.escapeHtml(nombreCompleto(a))}.`);
};

export const guardarAnuncio = async (raw: Partial<Anuncio>, ip: string): Promise<ResultadoAnuncio> => {
  const a = normalizarAnuncio(raw);
  if (!a) return { ok: false, codigo: 'invalida', mensaje: 'Datos incompletos o inválidos' };

  const captcha = await verificarCaptcha(a.token, ip);
  if (captcha === 'no-configurado') return { ok: false, codigo: 'no-configurado', mensaje: 'Formulario no disponible' };
  if (captcha === 'servicio') return { ok: false, codigo: 'servicio', mensaje: 'No se pudo verificar reCAPTCHA' };
  if (captcha !== 'ok') return { ok: false, codigo: 'captcha', mensaje: 'Verificación reCAPTCHA no superada' };

  await sequelize.query(
    `INSERT INTO ANUNCIA_LEADS (NOMBRE, APELLIDO, EMAIL, TELEFONO, EMPRESA, CARGO, PAIS, INTERES, MENSAJE, FECHA, IDIOMA)
     VALUES (:nombre, :apellido, :email, :telefono, :empresa, :cargo, :pais, :interes, :mensaje, NOW(), :idioma)`,
    {
      replacements: {
        nombre: a.nombre,
        apellido: a.apellido,
        email: a.email,
        telefono: a.telefono,
        empresa: a.empresa,
        cargo: a.cargo,
        pais: a.pais || null,
        interes: a.interes,
        mensaje: a.mensaje || null,
        idioma: a.idioma,
      },
      type: QueryTypes.INSERT,
    }
  );

  // Igual que en contacto.service.ts: si el mail falla no corta el flujo, la fila ya quedó guardada.
  if (mailer.activo()) {
    await mailer.enviarMail({ to: DESTINO, replyTo: a.email, subject: ASUNTOS[a.idioma], text: textoMail(a), html: htmlMail(a) });
  }

  return { ok: true };
};
