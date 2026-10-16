/**
 * Formulario de contacto general del sitio (contacto.cgi, migrado). A diferencia del formulario de la
 * ficha de una empresa (consultas.service.ts), acá no hay un anunciante al que avisarle: es contacto
 * general de VETAS, así que el mail siempre va a la misma casilla y la fila se guarda en CONSULTA_WEB
 * (no en EMAILSCLI) — son dos tablas y dos públicos distintos, aunque el mecanismo de mail sea el mismo.
 */
import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import { verificarCaptcha } from './consultas.service';
import * as mailer from './mailer.service';

export type LangContacto = 'es' | 'en' | 'br';

export interface Contacto {
  nombre: string;
  email: string;
  telefono: string;
  empresa: string;
  pais: string;
  mensaje: string;
  idioma: LangContacto;
  token: string;
}

export type ResultadoContacto =
  | { ok: true }
  | { ok: false; codigo: 'invalida' | 'captcha' | 'no-configurado' | 'servicio'; mensaje: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DESTINO = 'dsagra@gmail.com, info@vetas.com';

const texto = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);

/** Valida y limpia lo que llega del formulario. null si falta algo obligatorio o el email es inválido. */
export const normalizarContacto = (raw: Partial<Contacto>): Contacto | null => {
  const idiomaRaw = texto(raw.idioma, 2);
  const c: Contacto = {
    nombre: texto(raw.nombre, 255),
    email: texto(raw.email, 255),
    telefono: texto(raw.telefono, 50),
    empresa: texto(raw.empresa, 255),
    pais: texto(raw.pais, 100),
    mensaje: texto(raw.mensaje, 5000),
    idioma: idiomaRaw === 'en' || idiomaRaw === 'br' ? idiomaRaw : 'es',
    token: texto(raw.token, 4000),
  };
  if (!EMAIL.test(c.email) || !c.nombre || !c.mensaje) return null;
  return c;
};

const ASUNTOS: Record<LangContacto, string> = {
  es: 'Nuevo mensaje de contacto - VETAS.com',
  en: 'New contact form message - VETAS.com',
  br: 'Nova mensagem do formulário de contato - VETAS.com',
};

const textoMail = (c: Contacto): string =>
  `${c.nombre} escribió desde el formulario de contacto de VETAS.com:\n\n${c.mensaje}\n\n` +
  `Email: ${c.email}\n` +
  (c.empresa ? `Empresa: ${c.empresa}\n` : '') +
  (c.telefono ? `Teléfono: ${c.telefono}\n` : '') +
  (c.pais ? `País: ${c.pais}\n` : '') +
  `Idioma: ${c.idioma}\n`;

const filaDato = (label: string, valor: string): string =>
  `<tr><td style="padding:5px 0;width:100px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#7c8a76;vertical-align:top;">${mailer.escapeHtml(label)}</td>` +
  `<td style="padding:5px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#14281b;">${valor}</td></tr>`;

const htmlMail = (c: Contacto): string => {
  const datos =
    filaDato('Email', `<a href="mailto:${mailer.escapeHtml(c.email)}" style="color:#14281b;">${mailer.escapeHtml(c.email)}</a>`) +
    (c.empresa ? filaDato('Empresa', mailer.escapeHtml(c.empresa)) : '') +
    (c.telefono ? filaDato('Teléfono', mailer.escapeHtml(c.telefono)) : '') +
    (c.pais ? filaDato('País', mailer.escapeHtml(c.pais)) : '') +
    filaDato('Idioma', c.idioma.toUpperCase());

  const contenido = `
    <p style="margin:0 0 4px;font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:.03em;color:#5fa835;font-weight:700;">NUEVO MENSAJE DE CONTACTO</p>
    <h1 style="margin:0 0 20px;font-size:22px;font-weight:600;color:#14281b;">${mailer.escapeHtml(c.nombre)} escribió desde VETAS.com</h1>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7faf5;border-radius:8px;margin:0 0 24px;">
      <tr><td style="padding:18px 20px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#14281b;">${mailer.nl2br(mailer.escapeHtml(c.mensaje))}</td></tr>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${datos}</table>`;

  return mailer.layout(contenido, `Podés responder directo a este mail — le va a llegar a ${mailer.escapeHtml(c.nombre)}.`);
};

export const guardarContacto = async (raw: Partial<Contacto>, ip: string): Promise<ResultadoContacto> => {
  const c = normalizarContacto(raw);
  if (!c) return { ok: false, codigo: 'invalida', mensaje: 'Datos incompletos o inválidos' };

  const captcha = await verificarCaptcha(c.token, ip);
  if (captcha === 'no-configurado') return { ok: false, codigo: 'no-configurado', mensaje: 'Formulario no disponible' };
  if (captcha === 'servicio') return { ok: false, codigo: 'servicio', mensaje: 'No se pudo verificar reCAPTCHA' };
  if (captcha !== 'ok') return { ok: false, codigo: 'captcha', mensaje: 'Verificación reCAPTCHA no superada' };

  await sequelize.query(
    `INSERT INTO CONSULTA_WEB (NOMBRE, EMAIL, TELEFONO, EMPRESA, PAIS, MENSAJE, FECHA, IDIOMA)
     VALUES (:nombre, :email, :telefono, :empresa, :pais, :mensaje, NOW(), :idioma)`,
    {
      replacements: {
        nombre: c.nombre,
        email: c.email,
        telefono: c.telefono || null,
        empresa: c.empresa || null,
        pais: c.pais || null,
        mensaje: c.mensaje,
        idioma: c.idioma,
      },
      type: QueryTypes.INSERT,
    }
  );

  // Igual que en consultas.service.ts: si el mail falla no corta el flujo, la fila ya quedó guardada.
  if (mailer.activo()) {
    await mailer.enviarMail({ to: DESTINO, replyTo: c.email, subject: ASUNTOS[c.idioma], text: textoMail(c), html: htmlMail(c) });
  }

  return { ok: true };
};
