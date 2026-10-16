import { Request, Response } from 'express';
import config from '../config/config';
import * as newsletter from '../services/newsletter.service';
import { obtenerConfig } from '../services/config.service';
import * as suscripcionAdmin from '../services/suscripcion-admin.service';
import { escapeHtml } from '../services/mailer.service';
import { errorResponse, successResponse } from '../utils/response.utils';

/** POST /api/admin/newsletter/campanias { asunto, html, texto } — crea una campaña en cola */
export const crear = async (req: Request, res: Response) => {
  try {
    const c = await newsletter.crearCampania(req.body?.asunto, req.body?.html, req.body?.texto);
    res.status(201).json(successResponse(c, 'Campaña creada'));
  } catch (error) {
    if (error instanceof newsletter.ValidacionCampania) return res.status(400).json(errorResponse(error.message));
    console.error('Error creando la campaña de newsletter:', error);
    res.status(500).json(errorResponse('No se pudo crear la campaña'));
  }
};

/** GET /api/admin/newsletter/campanias — lista de campañas y su progreso */
export const listar = async (_req: Request, res: Response) => {
  try {
    res.json(successResponse(await newsletter.listarCampanias()));
  } catch (error) {
    console.error('Error listando campañas de newsletter:', error);
    res.status(500).json(errorResponse('No se pudieron obtener las campañas'));
  }
};

const fecha = (f: string | null): string => (f ? new Date(f).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }) : '—');

const ESTADO_LABEL: Record<string, string> = { pendiente: 'Pendiente', enviando: 'Enviando', completa: 'Completa' };
const IDIOMA_LABEL: Record<string, string> = { es: 'Español', en: 'English', br: 'Português' };

/** GET /api/admin/newsletter/estado?key=TU_ADMIN_API_KEY — pantalla de solo lectura para abrir en el
 *  navegador (bookmark) y ver de un vistazo si se están mandando los newsletters. Autenticación propia por
 *  query string, no por header, porque un link de navegador no puede mandar headers custom: por eso esta
 *  ruta queda fuera de requireAdminKey (ver newsletter.routes.ts) y valida `key` acá mismo. */
export const estado = async (req: Request, res: Response) => {
  res.set('Content-Type', 'text/html; charset=utf-8');
  if (!config.adminApiKey || req.query.key !== config.adminApiKey) {
    return res.status(401).send('<!doctype html><meta charset="utf-8"><p style="font-family:sans-serif;padding:40px;">No autorizado.</p>');
  }

  let campanias: Awaited<ReturnType<typeof newsletter.listarCampanias>> = [];
  let stats: Awaited<ReturnType<typeof suscripcionAdmin.estadisticas>> | null = null;
  let errorCarga: string | null = null;
  try {
    [campanias, stats] = await Promise.all([newsletter.listarCampanias(), suscripcionAdmin.estadisticas()]);
  } catch (error) {
    console.error('Error cargando la pantalla de estado del newsletter:', error);
    errorCarga = 'No se pudieron cargar los datos. Probá de nuevo en un rato.';
  }

  const filasCampanias = campanias
    .map(
      (c) => `
      <tr>
        <td>${escapeHtml(IDIOMA_LABEL[c.idioma ?? ''] ?? (c.tipo === 'manual' ? 'Todos' : '—'))}</td>
        <td>${escapeHtml(c.asunto)}</td>
        <td class="num">${c.enviados}</td>
        <td><span class="badge badge-${c.estado}">${ESTADO_LABEL[c.estado] ?? c.estado}</span></td>
        <td class="num">${c.aperturasUnicas}</td>
        <td class="num">${c.clicksUnicos}</td>
        <td>${fecha(c.creada)}</td>
      </tr>`
    )
    .join('');

  const filasIdioma = stats
    ? Object.entries(stats.porIdioma)
        .map(([idioma, cantidad]) => `<tr><td>${escapeHtml(IDIOMA_LABEL[idioma] ?? idioma)}</td><td class="num">${cantidad}</td></tr>`)
        .join('')
    : '';

  res.send(`<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="90">
<title>VETAS — Estado del newsletter</title>
<style>
  body { font-family: -apple-system, Arial, sans-serif; background: #f6f8f4; color: #14281b; margin: 0; padding: 24px 16px 60px; }
  .wrap { max-width: 920px; margin: 0 auto; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  .sub { color: #7c8a76; font-size: 13px; margin: 0 0 28px; }
  h2 { font-size: 15px; margin: 32px 0 10px; color: #14281b; }
  table { width: 100%; border-collapse: collapse; background: #fff; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 2px rgba(0,0,0,.06); }
  th, td { text-align: left; padding: 10px 12px; font-size: 13px; border-bottom: 1px solid #eef1ec; }
  th { background: #eef3ea; font-weight: 600; color: #42513f; }
  tr:last-child td { border-bottom: none; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .badge { display: inline-block; padding: 2px 9px; border-radius: 99px; font-size: 12px; font-weight: 600; }
  .badge-enviando { background: #fff3cd; color: #8a6d1a; }
  .badge-completa { background: #e1f3d8; color: #3b6b22; }
  .badge-pendiente { background: #e9ecef; color: #495057; }
  .cards { display: flex; gap: 12px; flex-wrap: wrap; margin-bottom: 8px; }
  .card { background: #fff; border-radius: 8px; padding: 14px 18px; box-shadow: 0 1px 2px rgba(0,0,0,.06); min-width: 120px; }
  .card .n { font-size: 22px; font-weight: 700; }
  .card .l { font-size: 12px; color: #7c8a76; }
  .error { background: #fde8e8; color: #9b2c2c; padding: 12px 16px; border-radius: 8px; font-size: 13px; }
  .empty { color: #7c8a76; font-size: 13px; padding: 16px; text-align: center; background: #fff; border-radius: 8px; }
</style>
</head>
<body>
<div class="wrap">
  <h1>Estado del newsletter</h1>
  <p class="sub">Actualizado ${fecha(new Date().toISOString())} · se refresca solo cada 90s</p>
  ${errorCarga ? `<p class="error">${escapeHtml(errorCarga)}</p>` : ''}
  ${
    stats
      ? `<h2>Suscriptores</h2>
  <div class="cards">
    <div class="card"><div class="n">${stats.total}</div><div class="l">Total</div></div>
    <div class="card"><div class="n">${stats.activos}</div><div class="l">Activos</div></div>
    <div class="card"><div class="n">${stats.inactivos}</div><div class="l">Inactivos</div></div>
  </div>
  <table><thead><tr><th>Idioma</th><th class="num">Suscriptores</th></tr></thead><tbody>${filasIdioma}</tbody></table>`
      : ''
  }
  <h2>Campañas</h2>
  ${
    campanias.length > 0
      ? `<table>
    <thead><tr><th>Idioma</th><th>Asunto</th><th class="num">Enviados</th><th>Estado</th><th class="num">Aperturas</th><th class="num">Clicks</th><th>Creada</th></tr></thead>
    <tbody>${filasCampanias}</tbody>
  </table>`
      : `<div class="empty">Todavía no hay campañas.</div>`
  }
</div>
</body>
</html>`);
};

/** POST /api/admin/newsletter/preview?idioma=es&to=alguien@mail.com — genera el contenido de HOY (sin
 *  tocar campañas ni cursores) y lo manda a ese destinatario puntual. */
export const preview = async (req: Request, res: Response) => {
  const idiomaRaw = String(req.query.idioma ?? 'es');
  const idioma = idiomaRaw === 'en' || idiomaRaw === 'br' ? idiomaRaw : 'es';
  const to = String(req.query.to ?? config.newsletter.controlEmail ?? '');
  if (!to) return res.status(400).json(errorResponse('Falta el destinatario (?to=) y no hay NEWSLETTER_CONTROL_EMAIL configurado'));
  try {
    const ok = await newsletter.enviarPreview(idioma, to, req.query.anunciante === '1');
    if (!ok) return res.status(503).json(errorResponse('No se pudo enviar (¿SMTP configurado?)'));
    res.json(successResponse({ enviado: true, idioma, to }, `Preview enviado a ${to}`));
  } catch (error) {
    console.error('Error mandando el preview del newsletter:', error);
    res.status(500).json(errorResponse('No se pudo generar/enviar el preview'));
  }
};

/** POST /api/admin/newsletter/anunciantes?revista=530 — arma (si todavía no existe) el envío a las empresas
 *  que anunciaron en esa revista. Normalmente no hace falta: lo dispara solo el newsletter diario el día
 *  que detecta una revista nueva. Sirve para el caso en que ese día ya pasó (p.ej. se subió esta función
 *  después de que cambió la revista) o para rearmar a mano. Sin ?revista usa la vigente. Es idempotente:
 *  si ya hay un envío de esa revista no crea otro. */
export const anunciantes = async (req: Request, res: Response) => {
  try {
    const pedida = parseInt(String(req.query.revista ?? ''), 10);
    const revista = Number.isInteger(pedida) && pedida > 0 ? pedida : (await obtenerConfig()).revista;
    if (!revista) return res.status(400).json(errorResponse('No hay revista vigente: indicá ?revista='));
    const r = await newsletter.prepararEnvioAnunciantes(revista);
    const mensaje = r.creadas > 0 ? `Quedaron ${r.destinatarios} anunciantes en cola; se mandan con las próximas tandas` : 'Ya existía un envío de esa revista (o no hay anunciantes con mail): no se creó nada';
    res.json(successResponse({ revista, ...r }, mensaje));
  } catch (error) {
    console.error('Error armando el envío a anunciantes:', error);
    res.status(500).json(errorResponse('No se pudo armar el envío a anunciantes'));
  }
};

/** POST /api/admin/newsletter/tanda?lote=3 — dispara la próxima tanda (esto es lo que pega el cron).
 *  Responde al toque (202) y manda en segundo plano: con varios mails por tanda, cada uno con su pausa
 *  (ver mandarLoteDeCampania), esperar a que termine todo antes de responder podía tardar 20-40+ segundos
 *  y, en un hosting con pocos procesos para la app, eso alcanzaba a sentirse como el sitio entero lento
 *  cada vez que pegaba el cron. */
export const tanda = async (req: Request, res: Response) => {
  const lote = parseInt(String(req.query.lote ?? ''), 10);
  const loteFinal = Number.isInteger(lote) && lote > 0 ? Math.min(lote, 50) : undefined;
  res.status(202).json(successResponse({ encolado: true }, 'Tanda en curso'));
  newsletter.enviarSiguienteLote(loteFinal).catch((error) => {
    console.error('Error mandando la tanda del newsletter:', error);
  });
};
