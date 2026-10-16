/**
 * Formulario "Enviar un mensaje" de las empresas. Guarda la consulta en EMAILSCLI igual que empresa.cgi (el
 * formato de la fila no puede cambiar), y además la manda por mail directo a USUARIOS.EMAIL del anunciante
 * (mismo email que usan para loguearse al panel). Con SMTP configurado y el envío OK, la fila queda con
 * ENVIO='s' para que el proceso viejo no la vuelva a mandar; sin SMTP, o si el envío falla, queda en 'n'
 * como antes, así ese proceso sigue siendo el respaldo.
 */
import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import config from '../config/config';
import { registrarAccion, ContextoVisita } from './empresas-conteo.service';
import { estadoEmpresa } from './empresas.service';
import * as mailer from './mailer.service';

export interface Consulta {
  email: string;
  empresa: string;
  nombre: string;
  telefono: string;
  pais: string;
  consulta: string;
  /** Campos extra que carga cada cliente en su formulario */
  extras: Record<string, string>;
  token: string;
}

export type ResultadoConsulta =
  | { ok: true }
  | { ok: false; codigo: 'invalida' | 'captcha' | 'no-configurado' | 'no-encontrada' | 'servicio'; mensaje: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Verifica el token de reCAPTCHA v2 contra Google. */
export const verificarCaptcha = async (token: string, ip: string): Promise<'ok' | 'invalido' | 'no-configurado' | 'servicio'> => {
  if (!config.recaptchaSecret) return 'no-configurado';
  if (!token) return 'invalido';
  try {
    const res = await fetch('https://www.google.com/recaptcha/api/siteverify', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret: config.recaptchaSecret, response: token, ...(ip ? { remoteip: ip } : {}) }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return 'servicio';
    const data = (await res.json()) as { success?: boolean };
    return data.success ? 'ok' : 'invalido';
  } catch {
    return 'servicio';
  }
};

const texto = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);

/** Valida y limpia lo que llega del formulario. Devuelve null si algo obligatorio falta o es inválido. */
export const normalizarConsulta = (raw: Partial<Consulta>): Consulta | null => {
  const c: Consulta = {
    email: texto(raw.email, 100),
    empresa: texto(raw.empresa, 150),
    nombre: texto(raw.nombre, 50),
    telefono: texto(raw.telefono, 30),
    pais: texto(raw.pais, 50),
    consulta: texto(raw.consulta, 5000),
    extras: {},
    token: texto(raw.token, 4000),
  };
  if (!EMAIL.test(c.email) || !c.nombre || !c.empresa || !c.consulta) return null;
  const extras = raw.extras && typeof raw.extras === 'object' ? Object.entries(raw.extras).slice(0, 20) : [];
  for (const [k, v] of extras) {
    const clave = texto(k, 60);
    if (clave) c.extras[clave] = texto(v, 500);
  }
  return c;
};

/** Texto de los campos extra, en el formato que ya usa EMAILSCLI.EXTRAS: " campo=valor<br>". */
export const extrasATexto = (extras: Record<string, string>): string =>
  Object.entries(extras)
    .map(([k, v]) => ` ${k.replace(/[<>]/g, '')}=${v.replace(/[<>]/g, '')}<br>`)
    .join('');

/** Email del anunciante a donde mandarle las consultas de su ficha (mismo que usa para el login del panel). */
const emailDeContacto = async (idEmpresa: number): Promise<string | null> => {
  const [u] = await sequelize.query<{ EMAIL: string | null }>('SELECT EMAIL FROM USUARIOS WHERE ID = :id', {
    replacements: { id: idEmpresa },
    type: QueryTypes.SELECT,
  });
  return u?.EMAIL && EMAIL.test(u.EMAIL) ? u.EMAIL : null;
};

const textoMail = (c: Consulta): string =>
  `${c.nombre} (${c.empresa}) te escribió desde tu Página Web Dinámica en VETAS.com:\n\n${c.consulta}\n\n` +
  `Email: ${c.email}\nTeléfono: ${c.telefono || '-'}\nPaís: ${c.pais || '-'}\n` +
  (Object.keys(c.extras).length ? `\n${Object.entries(c.extras).map(([k, v]) => `${k}: ${v}`).join('\n')}\n` : '') +
  `\nPodés responder directamente a este mail.`;

const filaDato = (label: string, valor: string): string =>
  `<tr><td style="padding:5px 0;width:100px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#7c8a76;vertical-align:top;">${mailer.escapeHtml(label)}</td>` +
  `<td style="padding:5px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#14281b;">${valor}</td></tr>`;

const htmlMail = (c: Consulta): string => {
  const datos =
    filaDato('Empresa', mailer.escapeHtml(c.empresa)) +
    filaDato('Email', `<a href="mailto:${mailer.escapeHtml(c.email)}" style="color:#14281b;">${mailer.escapeHtml(c.email)}</a>`) +
    (c.telefono ? filaDato('Teléfono', mailer.escapeHtml(c.telefono)) : '') +
    (c.pais ? filaDato('País', mailer.escapeHtml(c.pais)) : '') +
    Object.entries(c.extras)
      .map(([k, v]) => filaDato(k, mailer.escapeHtml(v)))
      .join('');

  const contenido = `
    <p style="margin:0 0 4px;font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:.03em;color:#5fa835;font-weight:700;">NUEVO MENSAJE DESDE TU PÁGINA WEB DINÁMICA EN VETAS.COM</p>
    <h1 style="margin:0 0 20px;font-size:22px;font-weight:600;color:#14281b;">${mailer.escapeHtml(c.nombre)} te escribió</h1>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7faf5;border-radius:8px;margin:0 0 24px;">
      <tr><td style="padding:18px 20px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#14281b;">${mailer.nl2br(mailer.escapeHtml(c.consulta))}</td></tr>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${datos}</table>`;

  return mailer.layout(contenido, `Podés responder directo a este mail — le va a llegar a ${mailer.escapeHtml(c.nombre)}, no a VETAS.`);
};

export const guardarConsulta = async (idEmpresa: number, raw: Partial<Consulta>, ctx: ContextoVisita): Promise<ResultadoConsulta> => {
  const c = normalizarConsulta(raw);
  if (!c) return { ok: false, codigo: 'invalida', mensaje: 'Datos incompletos o inválidos' };

  const { existe, activo } = await estadoEmpresa(idEmpresa);
  if (!existe) return { ok: false, codigo: 'no-encontrada', mensaje: 'Empresa no encontrada' };

  const captcha = await verificarCaptcha(c.token, ctx.ip);
  if (captcha === 'no-configurado') return { ok: false, codigo: 'no-configurado', mensaje: 'Formulario no disponible' };
  if (captcha === 'servicio') return { ok: false, codigo: 'servicio', mensaje: 'No se pudo verificar reCAPTCHA' };
  if (captcha !== 'ok') return { ok: false, codigo: 'captcha', mensaje: 'Verificación reCAPTCHA no superada' };

  let enviado = false;
  if (mailer.activo()) {
    const destino = await emailDeContacto(idEmpresa);
    if (destino) {
      enviado = await mailer.enviarMail({
        to: destino,
        replyTo: c.email,
        subject: `Nuevo mensaje desde tu Página Web Dinámica en VETAS.com — ${c.nombre}`,
        text: textoMail(c),
        html: htmlMail(c),
      });
    }
  }

  await sequelize.query(
    `INSERT INTO EMAILSCLI (ID_CLIENTE, NOMBRE, EMPRESA, EMAIL, MENSAJE, TEL, PAIS, FECHA, ENVIO, CLIENTE, EXTRAS, CAPTCHA, COMENTARIOS, RESPUESTA)
     VALUES (:id, :nombre, :empresa, :email, :mensaje, :tel, :pais, CURDATE(), :envio, :cliente, :extras, '1', '', '')`,
    {
      replacements: {
        id: idEmpresa,
        nombre: c.nombre,
        empresa: c.empresa,
        email: c.email,
        mensaje: c.consulta,
        tel: c.telefono,
        pais: c.pais,
        envio: enviado ? 's' : 'n',
        cliente: activo ? 'SI' : 'NO',
        extras: extrasATexto(c.extras),
      },
      type: QueryTypes.INSERT,
    }
  );
  // Las consultas las envían personas: se cuentan aunque el navegador no parezca "normal"
  await registrarAccion(idEmpresa, 'EMAIL', ctx).catch((error) => console.error('No se pudo contar el mensaje:', error));
  return { ok: true };
};
