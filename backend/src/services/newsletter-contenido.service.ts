/**
 * Arma el contenido del newsletter diario: la revista vigente (CONFIG.REVISTA, la misma que muestra la
 * home) + las últimas noticias. Se llama una vez por día, desde newsletter.service.ts, así que si cambió
 * la revista o salieron noticias nuevas, la próxima generación ya las trae solas — no hace falta ningún
 * paso extra cuando se publica una edición nueva.
 */
import config from '../config/config';
import { obtenerHome } from './home.service';
import * as mailer from './mailer.service';

const BASE: Record<'es' | 'en' | 'br', { magazine: string; news: string }> = {
  es: { magazine: '/revista-digital', news: '/noticias' },
  en: { magazine: '/en/digital-magazine', news: '/en/news' },
  br: { magazine: '/br/revista-digital', news: '/br/noticias' },
};

const TEXTOS = {
  es: {
    eyebrow: 'NUEVA EDICIÓN', edicion: (id: number) => `Edición ${id}`, enEsta: 'En esta edición:', leerRevista: 'Leer la revista completa', noticiasTitulo: 'Últimas noticias', leerMas: 'Leer más',
    asuntoCon: (ed: string) => `VETAS — ${ed} y las últimas noticias`, asuntoSin: 'VETAS — Las últimas noticias del sector',
    pie: 'Te llega esto porque estás suscripto al newsletter de VETAS.', bajaTexto: 'Darme de baja', htmlLang: 'es',
    introAnunciante: 'Tu empresa anunció en esta edición de VETAS. Así quedó:', pieAnunciante: 'Te escribimos porque tu empresa anunció en esta edición de VETAS.', bajaAnunciante: 'No recibir más estos mails',
  },
  en: {
    eyebrow: 'NEW ISSUE', edicion: (id: number) => `Issue ${id}`, enEsta: 'In this issue:', leerRevista: 'Read the full issue', noticiasTitulo: 'Latest news', leerMas: 'Read more',
    asuntoCon: (ed: string) => `VETAS — ${ed} and the latest news`, asuntoSin: 'VETAS — The latest industry news',
    pie: 'You’re getting this because you’re subscribed to the VETAS newsletter.', bajaTexto: 'Unsubscribe', htmlLang: 'en',
    introAnunciante: 'Your company advertised in this issue of VETAS. Here’s how it looks:', pieAnunciante: 'You’re getting this because your company advertised in this issue of VETAS.', bajaAnunciante: 'Stop receiving these emails',
  },
  br: {
    eyebrow: 'NOVA EDIÇÃO', edicion: (id: number) => `Edição ${id}`, enEsta: 'Nesta edição:', leerRevista: 'Ler a edição completa', noticiasTitulo: 'Últimas notícias', leerMas: 'Ler mais',
    asuntoCon: (ed: string) => `VETAS — ${ed} e as últimas notícias`, asuntoSin: 'VETAS — As últimas notícias do setor',
    pie: 'Você recebeu este e-mail porque está inscrito na newsletter da VETAS.', bajaTexto: 'Cancelar inscrição', htmlLang: 'pt-BR',
    introAnunciante: 'Sua empresa anunciou nesta edição da VETAS. Veja como ficou:', pieAnunciante: 'Você recebeu este e-mail porque sua empresa anunciou nesta edição da VETAS.', bajaAnunciante: 'Não receber mais estes e-mails',
  },
};

export interface ContenidoDiario {
  asunto: string;
  html: string;
  texto: string;
  revistaId: number | null;
}

/** `{{SALUDO}}` se resuelve por destinatario en newsletter.service.ts (con o sin nombre, según tenga
 *  cargado NOMBRE); acá solo se arma el resto, igual para todos. */
export const generarContenidoDiario = async (lang: 'es' | 'en' | 'br' = 'es', paraAnunciante = false): Promise<ContenidoDiario> => {
  const t = TEXTOS[lang];
  const base = BASE[lang];
  const home = await obtenerHome(lang);
  const revista = home.revista;
  const noticias = home.noticias.slice(0, 5);
  const url = (path: string) => `${config.media.baseUrl}${path}`;

  const asunto = revista ? t.asuntoCon(t.edicion(revista.id)) : t.asuntoSin;

  const bloqueRevista = revista
    ? `
      <p style="margin:0 0 4px;font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:.03em;color:#5fa835;font-weight:700;">${t.eyebrow}</p>
      <h1 style="margin:0 0 18px;font-size:22px;font-weight:600;color:#14281b;">${mailer.escapeHtml(t.edicion(revista.id))}</h1>
      <a href="${url(`${base.magazine}/${revista.id}`)}" style="display:block;margin:0 0 18px;">
        <img src="${url(revista.portada)}" alt="" width="200" style="display:block;border-radius:6px;border:1px solid #e3e8de;">
      </a>
      ${
        revista.bullets.length > 0
          ? `<p style="margin:0 0 8px;font-weight:600;color:#14281b;font-family:Arial,Helvetica,sans-serif;font-size:14px;">${t.enEsta}</p>
             <ul style="margin:0 0 20px;padding-left:20px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.7;color:#42513f;">
               ${revista.bullets.slice(0, 6).map((b) => `<li>${mailer.escapeHtml(b.titulo)}</li>`).join('')}
             </ul>`
          : ''
      }
      <a href="${url(`${base.magazine}/${revista.id}`)}" style="display:inline-block;margin:0 0 32px;padding:11px 20px;background:#72bf44;color:#14281b;font-weight:700;font-family:Arial,Helvetica,sans-serif;font-size:14px;text-decoration:none;border-radius:4px;">${t.leerRevista}</a>`
    : '';

  const bloqueNoticias =
    noticias.length > 0
      ? `
      <h2 style="margin:0 0 16px;font-size:18px;font-weight:600;color:#14281b;font-family:Georgia,'Times New Roman',serif;border-top:2px solid #14281b;padding-top:18px;">${t.noticiasTitulo}</h2>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        ${noticias
          .map((n) => {
            const href = url(`${base.news}/${n.id}`);
            const foto = n.imagen
              ? `<td width="90" style="padding-right:14px;vertical-align:top;">
                   <a href="${href}"><img src="${n.imagen}" width="90" height="90" alt="" style="display:block;width:90px;height:90px;object-fit:cover;border-radius:6px;background:#e2e7dc;"></a>
                 </td>`
              : '';
            return `
          <tr><td style="padding:0 0 20px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
              ${foto}
              <td style="vertical-align:top;">
                <a href="${href}" style="color:#14281b;text-decoration:none;font-weight:600;font-size:15px;font-family:Georgia,'Times New Roman',serif;">${mailer.escapeHtml(n.titulo)}</a>
                ${n.copete ? `<p style="margin:4px 0 6px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.5;color:#7c8a76;">${mailer.escapeHtml(n.copete)}</p>` : ''}
                <a href="${href}" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:700;color:#5fa835;text-decoration:none;">${t.leerMas} →</a>
              </td>
            </tr></table>
          </td></tr>`;
          })
          .join('')}
      </table>`
      : '';

  // Para los anunciantes de la edición (ver enviarCampaniaAnunciantes en newsletter.service.ts): no están
  // en SUSCRIPTORES, así que el pie explica por qué les llega y {{BAJA}} es un pedido por mail a VETAS.
  const intro = paraAnunciante
    ? `<p style="margin:0 0 24px;font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#14281b;">${mailer.escapeHtml(t.introAnunciante)}</p>`
    : '';
  const html = mailer.layout(
    `<p style="margin:0 0 ${paraAnunciante ? 8 : 24}px;font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#14281b;">{{SALUDO}}</p>${intro}${bloqueRevista}${bloqueNoticias}`,
    paraAnunciante
      ? `${t.pieAnunciante} <a href="{{BAJA}}" style="color:#7c8a76;">${t.bajaAnunciante}</a>.`
      : `${t.pie} <a href="{{BAJA}}" style="color:#7c8a76;">${t.bajaTexto}</a>.`,
    t.htmlLang
  );

  const lineasTexto = [
    '{{SALUDO}}',
    paraAnunciante ? t.introAnunciante : '',
    '',
    revista ? `${t.eyebrow}: ${t.edicion(revista.id)}` : '',
    revista ? `${t.leerRevista}: ${url(`${base.magazine}/${revista.id}`)}` : '',
    '',
    noticias.length > 0 ? t.noticiasTitulo : '',
    ...noticias.map((n) => `- ${n.titulo} — ${url(`${base.news}/${n.id}`)}`),
    '',
    paraAnunciante ? `${t.pieAnunciante}\n${t.bajaAnunciante}: {{BAJA}}` : 'Darme de baja: {{BAJA}}',
  ].filter((l) => l !== '');
  const texto = lineasTexto.join('\n');

  return { asunto, html, texto, revistaId: revista?.id ?? null };
};
