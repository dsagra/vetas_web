/**
 * Envío de mails por SMTP propio. Hoy lo usa únicamente el formulario "Enviar un mensaje" de las empresas
 * (ver consultas.service.ts): antes esa consulta solo se guardaba en EMAILSCLI y un proceso viejo de VETAS
 * la mandaba por mail; ahora la mandamos nosotros al instante y esa fila queda como respaldo/registro.
 *
 * Sin SMTP_HOST configurado, `activo()` da false y quien llame debe seguir dependiendo del proceso viejo
 * (dejar ENVIO='n') en vez de fallar.
 */
import nodemailer from 'nodemailer';
import config from '../config/config';

let transporte: ReturnType<typeof nodemailer.createTransport> | null = null;

const obtenerTransporte = () => {
  if (transporte) return transporte;
  if (!config.smtp.host) return null;
  transporte = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
    auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.password || '' } : undefined,
    // Sin esto, nodemailer abre una conexión SMTP nueva (con su propio handshake TLS) en CADA sendMail,
    // incluso llamando siempre al mismo transporter — con el newsletter mandando de a varios por tanda,
    // eso se sumaba segundo a segundo. maxConnections:1 mantiene el mismo comportamiento secuencial de
    // antes (nunca manda en paralelo, eso lo sigue regulando la pausa entre mails en newsletter.service),
    // solo que reutilizando la conexión en vez de reabrirla cada vez.
    pool: true,
    maxConnections: 1,
  });
  return transporte;
};

/** true si hay SMTP configurado y se puede intentar mandar mails directo. */
export const activo = (): boolean => !!config.smtp.host;

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  /** Headers extra (ej.: List-Unsubscribe, para la baja de un clic que exigen Gmail/Yahoo en envíos masivos). */
  headers?: Record<string, string>;
}

export const escapeHtml = (v: unknown): string =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** Texto plano con saltos de línea -> <br>, sobre algo ya escapado con escapeHtml. */
export const nl2br = (v: string): string => v.replace(/\n/g, '<br>');

/**
 * Envoltorio HTML con la identidad de VETAS (logo + verde institucional), para que cualquier mail
 * transaccional (esta consulta, y lo que se agregue después: recuperar contraseña, avisos, etc.) se vea
 * igual. `contenidoHtml` va dentro de la tarjeta blanca; se asume ya escapado por el caller.
 */
export const layout = (contenidoHtml: string, pie = 'Este mail lo mandó VETAS automáticamente.', lang = 'es'): string => `<!DOCTYPE html>
<html lang="${lang}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f6f0;font-family:Georgia,'Times New Roman',serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f0;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e3e8de;">
        <tr>
          <td style="background:linear-gradient(135deg,#72bf44 0%,#5fa835 100%);padding:22px 32px;">
            <img src="https://www.vetas.com/images/vetaslogo.png" width="120" height="37" alt="VETAS" style="display:block;border:0;">
          </td>
        </tr>
        <tr><td style="padding:32px;font-family:Georgia,'Times New Roman',serif;color:#14281b;">${contenidoHtml}</td></tr>
        <tr>
          <td style="padding:18px 32px;background:#f7faf5;border-top:1px solid #e3e8de;">
            <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#7c8a76;">${pie}</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

/** Manda un mail. Nunca tira: devuelve false y loguea si falla, para que el caller decida el respaldo. */
export const enviarMail = async (mail: Mail): Promise<boolean> => {
  const transporter = obtenerTransporte();
  if (!transporter) return false;
  try {
    await transporter.sendMail({
      from: config.smtp.from || config.smtp.user || undefined,
      to: mail.to,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
      replyTo: mail.replyTo,
      headers: mail.headers,
    });
    return true;
  } catch (error) {
    console.error(`No se pudo enviar el mail a ${mail.to}:`, error);
    return false;
  }
};
