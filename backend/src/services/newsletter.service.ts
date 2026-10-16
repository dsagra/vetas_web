/**
 * Newsletter propio (sin Brevo ni otro proveedor): se manda por el mismo SMTP que ya usan el contacto y
 * la consulta de empresa (mailer.service.ts), pero de a tandas chicas en vez de todo de una — un cron de
 * cPanel le pega a /api/admin/newsletter/tanda cada tantos minutos (ver NEWSLETTER_CRON.md).
 *
 * Por qué de a tandas: el hosting compartido corta el envío si mandás mucho de golpe (unos cientos por
 * hora, el número exacto lo pone el proveedor), y una IP que de repente manda miles se ve como spam para
 * Gmail/Yahoo aunque el contenido sea legítimo. Con lotes chicos y frecuentes, 300/día queda muy por
 * debajo de cualquier límite razonable y nunca hay un envío "de golpe".
 *
 * Dos tipos de campaña (columna TIPO):
 * - 'diario': se genera sola, una vez por día, EN CADA IDIOMA POR SEPARADO (revista vigente + últimas
 *   noticias, en el idioma de esa campaña — ver newsletter-contenido.service.ts), y se manda de a tandas
 *   durante el día. Hay 3 rotaciones independientes (es/en/br), cada una solo entre los suscriptores de
 *   ese idioma: cada quien recibe el newsletter en el idioma que eligió al suscribirse. Si al otro día una
 *   no había terminado de llegarle a toda la lista de ese idioma, se cierra igual (el contenido ya quedó
 *   viejo) y arranca una nueva con contenido fresco, CONTINUANDO esa rotación donde había quedado el
 *   cursor — así nadie recibe el mismo día dos veces ni se queda afuera para siempre. Cuando el cursor de
 *   un idioma llega al final de su lista activa, arranca de nuevo desde el principio (es un newsletter
 *   continuo, no una campaña con un final).
 * - 'manual': se crea a mano con POST /campanias, para algo puntual aparte del día a día (un anuncio
 *   especial, por ejemplo) — un solo contenido para todos los idiomas. Si hay una manual en cola, se manda
 *   antes que las diarias (ese tick no toca las diarias).
 *
 * - 'anunciantes': cuando la edición diaria detecta que CAMBIÓ la revista vigente (ayer promocionaba la
 *   529, hoy la 530), ese mismo día se arma un envío a las empresas que anunciaron en la nueva (ver
 *   prepararEnvioAnunciantes). Una campaña por idioma, con destinatarios fijos en NEWSLETTER_DESTINATARIOS, y
 *   se manda ANTES que la rotación diaria y con un lote más grande, para que llegue el mismo día.
 *
 * CURSOR_ID guarda hasta qué SUSCRIPTORES.ID ya se procesó en esa campaña: si el cron se corta a la mitad,
 * la próxima tanda sigue donde quedó, nunca repite ni saltea a nadie.
 */
import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import config from '../config/config';
import * as mailer from './mailer.service';
import { generarContenidoDiario } from './newsletter-contenido.service';
import { esUrlPropia } from './newsletter-tracking.service';

export const LOTE_POR_DEFECTO = 3;

type LangSuscripcion = 'es' | 'en' | 'br';

const BASE_BAJA: Record<LangSuscripcion, string> = {
  es: '/baja',
  en: '/en/unsubscribe',
  br: '/br/cancelar',
};

const SALUDOS: Record<LangSuscripcion, (nombre: string) => string> = {
  es: (n) => (n ? `Hola ${n},` : '¡Hola!'),
  en: (n) => (n ? `Hi ${n},` : 'Hi there!'),
  br: (n) => (n ? `Olá ${n},` : 'Olá!'),
};

export interface Campania {
  id: number;
  tipo: 'manual' | 'diario' | 'anunciantes';
  idioma: LangSuscripcion | null;
  asunto: string;
  cursorId: number;
  enviados: number;
  estado: 'pendiente' | 'enviando' | 'completa';
  creada: string;
  completada: string | null;
  aperturasUnicas: number;
  clicksUnicos: number;
}

interface FilaCampania {
  ID: number;
  TIPO: 'manual' | 'diario' | 'anunciantes';
  IDIOMA: LangSuscripcion | null;
  ASUNTO: string;
  HTML: string;
  TEXTO: string;
  REVISTA_ID: number | null;
  CURSOR_ID: number;
  ENVIADOS: number;
  ESTADO: 'pendiente' | 'enviando' | 'completa';
  CREADA: string;
  COMPLETADA: string | null;
}

const aCampania = (f: FilaCampania, stats?: { aperturas: number; clicks: number }): Campania => ({
  id: f.ID,
  tipo: f.TIPO,
  idioma: f.IDIOMA,
  asunto: f.ASUNTO,
  cursorId: f.CURSOR_ID,
  enviados: f.ENVIADOS,
  estado: f.ESTADO,
  creada: f.CREADA,
  completada: f.COMPLETADA,
  aperturasUnicas: stats?.aperturas ?? 0,
  clicksUnicos: stats?.clicks ?? 0,
});

export class ValidacionCampania extends Error {}

/** Crea una campaña manual, en cola (no manda nada todavía). `html`/`texto` pueden usar {{SALUDO}} y
 *  {{BAJA}} — se resuelven por destinatario al mandar, igual que en la diaria automática. */
export const crearCampania = async (asunto: string, html: string, texto: string): Promise<Campania> => {
  const a = String(asunto ?? '').trim().slice(0, 255);
  const h = String(html ?? '').trim();
  const t = String(texto ?? '').trim();
  if (!a) throw new ValidacionCampania('Falta el asunto');
  if (!h) throw new ValidacionCampania('Falta el contenido HTML');
  if (!t) throw new ValidacionCampania('Falta el contenido en texto plano');

  const [id] = (await sequelize.query(`INSERT INTO NEWSLETTER_CAMPANIAS (TIPO, ASUNTO, HTML, TEXTO) VALUES ('manual', :asunto, :html, :texto)`, {
    replacements: { asunto: a, html: h, texto: t },
    type: QueryTypes.INSERT,
  })) as [number, number];

  return { id, tipo: 'manual', idioma: null, asunto: a, cursorId: 0, enviados: 0, estado: 'pendiente', creada: new Date().toISOString(), completada: null, aperturasUnicas: 0, clicksUnicos: 0 };
};

export const listarCampanias = async (): Promise<Campania[]> => {
  const filas = await sequelize.query<FilaCampania>('SELECT * FROM NEWSLETTER_CAMPANIAS ORDER BY CREADA DESC', { type: QueryTypes.SELECT });
  const stats = await sequelize.query<{ CAMPANIA_ID: number; TIPO: 'apertura' | 'click'; UNICOS: number }>(
    `SELECT CAMPANIA_ID, TIPO, COUNT(DISTINCT SUSCRIPTOR_ID) AS UNICOS FROM NEWSLETTER_EVENTOS GROUP BY CAMPANIA_ID, TIPO`,
    { type: QueryTypes.SELECT }
  );
  const porCampania = new Map<number, { aperturas: number; clicks: number }>();
  for (const s of stats) {
    const actual = porCampania.get(s.CAMPANIA_ID) ?? { aperturas: 0, clicks: 0 };
    if (s.TIPO === 'apertura') actual.aperturas = Number(s.UNICOS);
    else actual.clicks = Number(s.UNICOS);
    porCampania.set(s.CAMPANIA_ID, actual);
  }
  return filas.map((f) => aCampania(f, porCampania.get(f.ID)));
};

const linkBaja = (token: string, idioma: LangSuscripcion): string => `${config.media.baseUrl}${BASE_BAJA[idioma]}?token=${encodeURIComponent(token)}`;

/** Etiquetas de campaña de Google Analytics: sin ellas, el tráfico que llega desde un link del mail entra
 *  como "Direct" y no se puede saber cuánto trae el newsletter. source/medium son fijos; campaign distingue
 *  qué envío fue (la edición diaria de ese día, o el aviso a anunciantes de la revista N) y content el idioma.
 *  Se agregan al link real de destino, antes de pasar por el redirector de clicks, así que valen igual aunque
 *  ese redirector no estuviera. */
const utmDeCampania = (c: FilaCampania): Record<string, string> => {
  const dia = new Date(c.CREADA).toISOString().slice(0, 10);
  const campana = c.TIPO === 'anunciantes' ? `anunciantes_revista_${c.REVISTA_ID ?? 'sin_revista'}` : c.TIPO === 'diario' ? `diario_${dia}` : `manual_${c.ID}`;
  return { utm_source: 'newsletter', utm_medium: 'email', utm_campaign: campana, ...(c.IDIOMA ? { utm_content: c.IDIOMA } : {}) };
};

/** Agrega las etiquetas utm_* a un link propio. Si el link ya trae utm_source (alguien lo armó a mano con
 *  sus propias etiquetas) se respeta tal cual. Conserva el formato original: relativo sigue siendo relativo. */
const conUtm = (href: string, utm: Record<string, string>): string => {
  try {
    const u = new URL(href.replace(/&amp;/g, '&'), config.media.baseUrl);
    if (u.searchParams.has('utm_source')) return href;
    for (const [k, v] of Object.entries(utm)) u.searchParams.set(k, v);
    return href.startsWith('/') ? `${u.pathname}${u.search}${u.hash}` : u.toString();
  } catch {
    return href;
  }
};

/** Analítica (aperturas/clicks — ver newsletter-tracking.service.ts): agrega el píxel de apertura al
 *  final del HTML y hace pasar cada link por /api/newsletter/click, salvo el de baja (ese nunca se
 *  trackea ni se reescribe: la baja tiene que seguir funcionando igual aunque fallara el tracking). Solo
 *  toca el HTML — el texto plano queda con los links reales, no tiene sentido envolverlos ahí. */
const conTracking = (html: string, campania: FilaCampania, suscriptorId: number): string => {
  const campaniaId = campania.ID;
  const utm = utmDeCampania(campania);
  const pixel = `${config.media.baseUrl}/api/newsletter/pixel?c=${campaniaId}&s=${suscriptorId}`;
  const click = (destino: string) => `${config.media.baseUrl}/api/newsletter/click?c=${campaniaId}&s=${suscriptorId}&u=${encodeURIComponent(destino)}`;

  const conClicks = html.replace(/href="([^"]+)"/g, (coincidencia, href: string) => {
    if (BASE_BAJA.es && (href.includes(BASE_BAJA.es) || href.includes(BASE_BAJA.en) || href.includes(BASE_BAJA.br))) return coincidencia;
    if (!esUrlPropia(href)) return coincidencia; // no se trackean (ni se tocan) links a sitios ajenos
    return `href="${click(conUtm(href, utm))}"`;
  });

  return conClicks.replace('</body>', `<img src="${pixel}" width="1" height="1" alt="" style="display:block;border:0;" />\n</body>`);
};

const IDIOMAS: LangSuscripcion[] = ['es', 'en', 'br'];

/** Resuelve {{SALUDO}}/{{BAJA}}/{{NOMBRE}} con valores genéricos (sin destinatario real detrás) — lo que
 *  comparten la copia de control diaria y el envío de preview a pedido. */
const conPlaceholdersGenericos = (contenido: { html: string; texto: string }, idioma: LangSuscripcion) => {
  const saludo = SALUDOS[idioma]('');
  const baja = `${config.media.baseUrl}${BASE_BAJA[idioma]}`;
  return {
    html: contenido.html.replace(/\{\{BAJA\}\}/g, baja).replace(/\{\{SALUDO\}\}/g, mailer.escapeHtml(saludo)).replace(/\{\{NOMBRE\}\}/g, ''),
    texto: contenido.texto.replace(/\{\{BAJA\}\}/g, baja).replace(/\{\{SALUDO\}\}/g, saludo).replace(/\{\{NOMBRE\}\}/g, ''),
  };
};

/** Manda una copia del contenido recién generado a config.newsletter.controlEmail (ver NEWSLETTER_CRON.md)
 *  — una por idioma, una sola vez por día (justo cuando se genera, no en cada tick del cron). Es solo para
 *  poder revisar cómo está llegando el newsletter sin tener que esperar a ser uno de los suscriptores de la
 *  rotación; si falla, se loguea y no corta la generación real de la campaña. */
const enviarCopiaControl = async (contenido: { asunto: string; html: string; texto: string }, idioma: LangSuscripcion): Promise<void> => {
  if (!config.newsletter.controlEmail) return;
  try {
    const { html, texto } = conPlaceholdersGenericos(contenido, idioma);
    await mailer.enviarMail({ to: config.newsletter.controlEmail, subject: `[Control ${idioma}] ${contenido.asunto}`, html, text: texto });
  } catch (error) {
    console.error('Error mandando la copia de control del newsletter:', error);
  }
};

/** Genera el contenido de HOY (fresco, sin tocar NEWSLETTER_CAMPANIAS ni ningún cursor) y lo manda a un
 *  destinatario puntual — para poder pedir "mandame uno de prueba" sin esperar a la próxima edición real
 *  ni afectar la rotación de nadie. */
export const enviarPreview = async (idioma: LangSuscripcion, destino: string, paraAnunciante = false): Promise<boolean> => {
  const contenido = await generarContenidoDiario(idioma, paraAnunciante);
  const { html, texto } = conPlaceholdersGenericos(contenido, idioma);
  return mailer.enviarMail({ to: destino, subject: `[Preview ${idioma}] ${contenido.asunto}`, html, text: texto });
};

/** La campaña diaria de hoy en ese idioma, si ya se generó. */
const campaniaDiariaDeHoy = async (idioma: LangSuscripcion): Promise<FilaCampania | null> => {
  const [c] = await sequelize.query<FilaCampania>(
    `SELECT * FROM NEWSLETTER_CAMPANIAS WHERE TIPO = 'diario' AND IDIOMA = :idioma AND DATE(CREADA) = CURDATE() LIMIT 1`,
    { replacements: { idioma }, type: QueryTypes.SELECT }
  );
  return c ?? null;
};

/** Genera la campaña diaria de hoy EN ESE IDIOMA si todavía no existe, continuando la rotación de
 *  suscriptores de ese idioma donde había quedado la de ayer (o volviendo al principio si ya le había
 *  llegado a toda la lista activa de ese idioma). Cada idioma tiene su propia rotación, independiente de
 *  los otros dos. */
const asegurarCampaniaDiaria = async (idioma: LangSuscripcion): Promise<FilaCampania> => {
  const existente = await campaniaDiariaDeHoy(idioma);
  if (existente) return existente;

  const [anterior] = await sequelize.query<FilaCampania>(
    `SELECT * FROM NEWSLETTER_CAMPANIAS WHERE TIPO = 'diario' AND IDIOMA = :idioma ORDER BY CREADA DESC LIMIT 1`,
    { replacements: { idioma }, type: QueryTypes.SELECT }
  );
  if (anterior && anterior.ESTADO !== 'completa') {
    // No llegó a mandarle a toda la lista de este idioma antes de que cambiara el día: se cierra igual
    // (ese contenido ya quedó viejo) — hoy arranca con contenido fresco, sin repetirle a quien ya recibió
    // esta edición.
    await sequelize.query(`UPDATE NEWSLETTER_CAMPANIAS SET ESTADO = 'completa', COMPLETADA = NOW() WHERE ID = :id`, {
      replacements: { id: anterior.ID },
      type: QueryTypes.UPDATE,
    });
  }

  let cursorInicial = anterior?.CURSOR_ID ?? 0;
  const [{ quedan }] = await sequelize.query<{ quedan: number }>(
    'SELECT COUNT(*) AS quedan FROM SUSCRIPTORES WHERE ACTIVO = 1 AND IDIOMA = :idioma AND ID > :cursor',
    { replacements: { idioma, cursor: cursorInicial }, type: QueryTypes.SELECT }
  );
  if (Number(quedan) === 0) cursorInicial = 0; // ya le llegó a toda la lista activa de este idioma: vuelta a empezar

  const contenido = await generarContenidoDiario(idioma);
  await enviarCopiaControl(contenido, idioma);
  const [id] = (await sequelize.query(
    `INSERT INTO NEWSLETTER_CAMPANIAS (TIPO, IDIOMA, ASUNTO, HTML, TEXTO, REVISTA_ID, CURSOR_ID, ESTADO) VALUES ('diario', :idioma, :asunto, :html, :texto, :revistaId, :cursorInicial, 'enviando')`,
    {
      replacements: { idioma, asunto: contenido.asunto, html: contenido.html, texto: contenido.texto, revistaId: contenido.revistaId, cursorInicial },
      type: QueryTypes.INSERT,
    }
  )) as [number, number];

  // Revista nueva: ayer (la última diaria con revista) se promocionaba otra. Se avisa a los anunciantes de
  // la nueva ese mismo día. Nunca tira abajo la generación de la diaria: si falla, se loguea y listo.
  const revistaAnterior = await ultimaRevistaPromocionada(id);
  if (contenido.revistaId && revistaAnterior && revistaAnterior !== contenido.revistaId) {
    await prepararEnvioAnunciantes(contenido.revistaId).catch((error) => console.error('Error armando el envío a anunciantes de la revista nueva:', error));
  }

  return {
    ID: id,
    TIPO: 'diario',
    IDIOMA: idioma,
    ASUNTO: contenido.asunto,
    HTML: contenido.html,
    TEXTO: contenido.texto,
    REVISTA_ID: contenido.revistaId,
    CURSOR_ID: cursorInicial,
    ENVIADOS: 0,
    ESTADO: 'enviando',
    CREADA: new Date().toISOString(),
    COMPLETADA: null,
  };
};

interface FilaSuscriptor {
  ID: number;
  EMAIL: string;
  NOMBRE: string | null;
  IDIOMA: LangSuscripcion | null;
  TOKEN: string | null;
}

const mandarLoteDeCampania = async (campania: FilaCampania, lote: number): Promise<{ campaniaId: number; idioma: LangSuscripcion | null; enviados: number; estado: string }> => {
  // Una 'diario' solo le manda a los suscriptores de SU idioma; una 'manual' (IDIOMA null) le manda a
  // todos, sin importar cuál hayan elegido.
  const suscriptores = await sequelize.query<FilaSuscriptor>(
    `SELECT ID, EMAIL, NOMBRE, IDIOMA, TOKEN FROM SUSCRIPTORES WHERE ACTIVO = 1 AND ID > :cursor ${campania.IDIOMA ? 'AND IDIOMA = :idioma ' : ''}ORDER BY ID LIMIT :lote`,
    { replacements: { cursor: campania.CURSOR_ID, idioma: campania.IDIOMA, lote }, type: QueryTypes.SELECT }
  );

  let enviados = 0;
  let ultimoId = campania.CURSOR_ID;
  for (const s of suscriptores) {
    const idioma: LangSuscripcion = s.IDIOMA === 'en' || s.IDIOMA === 'br' ? s.IDIOMA : 'es';
    // Un suscriptor viejo (de antes del trigger que generaba TOKEN, o migrado a mano) puede no tener
    // token: sin eso no hay link de baja seguro, así que se lo salta en vez de mandar un mail sin baja.
    if (s.TOKEN) {
      const baja = linkBaja(s.TOKEN, idioma);
      const saludo = SALUDOS[idioma](s.NOMBRE || '');
      const htmlPersonalizado = campania.HTML.replace(/\{\{BAJA\}\}/g, baja)
        .replace(/\{\{SALUDO\}\}/g, mailer.escapeHtml(saludo))
        .replace(/\{\{NOMBRE\}\}/g, mailer.escapeHtml(s.NOMBRE || ''));
      const ok = await mailer.enviarMail({
        to: s.EMAIL,
        subject: campania.ASUNTO,
        html: conTracking(htmlPersonalizado, campania, s.ID),
        text: campania.TEXTO.replace(/\{\{BAJA\}\}/g, baja).replace(/\{\{SALUDO\}\}/g, saludo).replace(/\{\{NOMBRE\}\}/g, s.NOMBRE || ''),
        headers: { 'List-Unsubscribe': `<${baja}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
      });
      if (ok) enviados++;
    }
    ultimoId = s.ID;
    // Pausa chica entre cada mail de la tanda: la SMTP del hosting también tiene su propio límite de
    // conexiones/segundo, y de paso no satura la conexión con el cron corriendo cada pocos minutos.
    await new Promise((r) => setTimeout(r, 1500));
  }

  const completa = suscriptores.length < lote;
  await sequelize.query(
    `UPDATE NEWSLETTER_CAMPANIAS SET CURSOR_ID = :ultimoId, ENVIADOS = ENVIADOS + :enviados${completa ? `, ESTADO = 'completa', COMPLETADA = NOW()` : ''} WHERE ID = :id`,
    { replacements: { ultimoId, enviados, id: campania.ID }, type: QueryTypes.UPDATE }
  );

  return { campaniaId: campania.ID, idioma: campania.IDIOMA, enviados, estado: completa ? 'completa' : 'enviando' };
};

// ---------------------------------------------------------------------------
// Envío a los anunciantes de la revista nueva
// ---------------------------------------------------------------------------

const EMAIL_INFO = 'info@vetas.com';
/** Mínimo de mails por tick para estas campañas: tienen que llegar el mismo día en que sale la revista,
 *  así que no pueden esperar al ritmo lento de la rotación de suscriptores (lote=2 por idioma). */
const LOTE_ANUNCIANTES = 5;

/** REVISTA_ID de la última campaña diaria anterior a `exceptoId` que haya promocionado una revista. */
const ultimaRevistaPromocionada = async (exceptoId: number): Promise<number | null> => {
  const [fila] = await sequelize.query<{ REVISTA_ID: number }>(
    `SELECT REVISTA_ID FROM NEWSLETTER_CAMPANIAS WHERE TIPO = 'diario' AND REVISTA_ID IS NOT NULL AND ID < :exceptoId ORDER BY ID DESC LIMIT 1`,
    { replacements: { exceptoId }, type: QueryTypes.SELECT }
  );
  return fila?.REVISTA_ID ?? null;
};

const idiomaDeAnunciante = (v: string | null): LangSuscripcion => {
  const c = String(v ?? '').trim().toLowerCase();
  return c === 'en' ? 'en' : c === 'br' || c === 'pt' ? 'br' : 'es';
};

const EMAIL_VALIDO = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

/** USUARIOS.EMAIL es un texto libre de 50 caracteres: a veces trae más de una dirección ("a@x.com; b@x.com"). */
const emailsDe = (crudo: string | null): string[] =>
  String(crudo ?? '')
    .split(/[\s,;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.length <= 255 && EMAIL_VALIDO.test(e));

/** Congela la lista de empresas que anunciaron en `revistaId` (USUARIOS.ACTIVO_REVISTA, el mismo criterio
 *  que usa el sitio para decir "figura en la edición") y crea una campaña por idioma con su contenido.
 *  Es idempotente: si ya existe una campaña 'anunciantes' de esa revista no hace nada, así no se vuelve a
 *  mandar aunque se regenere la diaria. Quien se dio de baja del newsletter (SUSCRIPTORES.ACTIVO = 0) con
 *  esa misma dirección queda afuera: se respeta la baja. */
export const prepararEnvioAnunciantes = async (revistaId: number): Promise<{ creadas: number; destinatarios: number }> => {
  const [{ ya }] = await sequelize.query<{ ya: number }>(`SELECT COUNT(*) AS ya FROM NEWSLETTER_CAMPANIAS WHERE TIPO = 'anunciantes' AND REVISTA_ID = :revistaId`, {
    replacements: { revistaId },
    type: QueryTypes.SELECT,
  });
  if (Number(ya) > 0) return { creadas: 0, destinatarios: 0 };

  const [empresas, bajas] = await Promise.all([
    sequelize.query<{ ID: number; EMAIL: string | null; IDIOMA: string | null }>(
      `SELECT ID, EMAIL, IDIOMA FROM USUARIOS WHERE ACTIVO_REVISTA = :revistaId AND EMAIL IS NOT NULL AND EMAIL <> '' ORDER BY ID`,
      { replacements: { revistaId }, type: QueryTypes.SELECT }
    ),
    sequelize.query<{ EMAIL: string }>('SELECT LOWER(EMAIL) AS EMAIL FROM SUSCRIPTORES WHERE ACTIVO = 0', { type: QueryTypes.SELECT }),
  ]);
  const dadosDeBaja = new Set(bajas.map((b) => b.EMAIL));

  const porIdioma: Record<LangSuscripcion, { usuarioId: number; email: string }[]> = { es: [], en: [], br: [] };
  const vistos = new Set<string>();
  for (const e of empresas) {
    for (const email of emailsDe(e.EMAIL)) {
      if (vistos.has(email) || dadosDeBaja.has(email)) continue;
      vistos.add(email);
      porIdioma[idiomaDeAnunciante(e.IDIOMA)].push({ usuarioId: e.ID, email });
    }
  }

  let creadas = 0;
  let destinatarios = 0;
  for (const idioma of IDIOMAS) {
    const lista = porIdioma[idioma];
    if (lista.length === 0) continue;
    const contenido = await generarContenidoDiario(idioma, true);
    const [campaniaId] = (await sequelize.query(
      `INSERT INTO NEWSLETTER_CAMPANIAS (TIPO, IDIOMA, ASUNTO, HTML, TEXTO, REVISTA_ID, ESTADO) VALUES ('anunciantes', :idioma, :asunto, :html, :texto, :revistaId, 'enviando')`,
      { replacements: { idioma, asunto: contenido.asunto, html: contenido.html, texto: contenido.texto, revistaId }, type: QueryTypes.INSERT }
    )) as [number, number];
    for (let i = 0; i < lista.length; i += 200) {
      const trozo = lista.slice(i, i + 200);
      await sequelize.query(
        `INSERT IGNORE INTO NEWSLETTER_DESTINATARIOS (CAMPANIA_ID, USUARIO_ID, EMAIL) VALUES ${trozo.map(() => '(?, ?, ?)').join(', ')}`,
        { replacements: trozo.flatMap((d) => [campaniaId, d.usuarioId, d.email]), type: QueryTypes.INSERT }
      );
    }
    creadas++;
    destinatarios += lista.length;
  }
  console.log(`[newsletter] revista ${revistaId} nueva: ${destinatarios} anunciantes en cola (${creadas} campaña/s)`);
  return { creadas, destinatarios };
};

const mandarLoteAnunciantes = async (campania: FilaCampania, lote: number): Promise<{ campaniaId: number; idioma: LangSuscripcion | null; enviados: number; estado: string }> => {
  const idioma: LangSuscripcion = campania.IDIOMA ?? 'es';
  const pendientes = await sequelize.query<{ ID: number; EMAIL: string }>(
    'SELECT ID, EMAIL FROM NEWSLETTER_DESTINATARIOS WHERE CAMPANIA_ID = :id AND ENVIADO = 0 ORDER BY ID LIMIT :lote',
    { replacements: { id: campania.ID, lote }, type: QueryTypes.SELECT }
  );

  // No hay token de baja (no son suscriptores): la baja es un pedido por mail a VETAS.
  const baja = `mailto:${EMAIL_INFO}?subject=${encodeURIComponent('Baja de los mails de VETAS')}`;
  const saludo = SALUDOS[idioma]('');
  const htmlBase = campania.HTML.replace(/\{\{BAJA\}\}/g, baja).replace(/\{\{SALUDO\}\}/g, mailer.escapeHtml(saludo)).replace(/\{\{NOMBRE\}\}/g, '');
  const texto = campania.TEXTO.replace(/\{\{BAJA\}\}/g, baja).replace(/\{\{SALUDO\}\}/g, saludo).replace(/\{\{NOMBRE\}\}/g, '');

  let enviados = 0;
  for (const d of pendientes) {
    const ok = await mailer.enviarMail({
      to: d.EMAIL,
      subject: campania.ASUNTO,
      // El id del destinatario va donde en las diarias va el del suscriptor: las estadísticas se cuentan
      // por campaña, así que no se pisa con los ids de SUSCRIPTORES.
      html: conTracking(htmlBase, campania, d.ID),
      text: texto,
      headers: { 'List-Unsubscribe': `<${baja}>` },
    });
    // Se marca como enviado aunque falle: reintentar para siempre una dirección que rebota empeora la
    // reputación de envío; lo que no salió queda registrado en el log.
    await sequelize.query('UPDATE NEWSLETTER_DESTINATARIOS SET ENVIADO = 1, FECHA_ENVIO = NOW() WHERE ID = :id', { replacements: { id: d.ID }, type: QueryTypes.UPDATE });
    if (ok) enviados++;
    else console.error(`[newsletter] no se pudo mandar el aviso de revista a ${d.EMAIL} (campaña ${campania.ID})`);
    await new Promise((r) => setTimeout(r, 1500));
  }

  const [{ quedan }] = await sequelize.query<{ quedan: number }>('SELECT COUNT(*) AS quedan FROM NEWSLETTER_DESTINATARIOS WHERE CAMPANIA_ID = :id AND ENVIADO = 0', {
    replacements: { id: campania.ID },
    type: QueryTypes.SELECT,
  });
  const completa = Number(quedan) === 0;
  await sequelize.query(
    `UPDATE NEWSLETTER_CAMPANIAS SET ENVIADOS = ENVIADOS + :enviados${completa ? `, ESTADO = 'completa', COMPLETADA = NOW()` : ''} WHERE ID = :id`,
    { replacements: { enviados, id: campania.ID }, type: QueryTypes.UPDATE }
  );
  return { campaniaId: campania.ID, idioma: campania.IDIOMA, enviados, estado: completa ? 'completa' : 'enviando' };
};

export interface ResultadoTanda {
  campaniaId: number | null;
  idioma: LangSuscripcion | null;
  enviados: number;
  estado: string;
}

/** Manda la próxima tanda: una manual pendiente si hay (ese tick no toca las diarias), si no la diaria de
 *  hoy DE CADA IDIOMA (se generan solas si todavía no existen) — una detrás de otra, cada una con su
 *  propio `lote`. Esto es lo que llama el endpoint del cron, que ahora responde al toque y la deja correr
 *  en segundo plano (ver newsletter.controller.ts#tanda) — por eso el candado de abajo: si por lo que sea
 *  una tanda tarda más que el intervalo del cron, la próxima no se superpone, nunca manda dos a la vez. */
let tandaEnCurso = false;

export const enviarSiguienteLote = async (lote = LOTE_POR_DEFECTO): Promise<ResultadoTanda[]> => {
  if (!mailer.activo()) return [{ campaniaId: null, idioma: null, enviados: 0, estado: 'smtp-no-configurado' }];
  if (tandaEnCurso) return [{ campaniaId: null, idioma: null, enviados: 0, estado: 'tanda-en-curso' }];

  tandaEnCurso = true;
  try {
    const [manual] = await sequelize.query<FilaCampania>(
      `SELECT * FROM NEWSLETTER_CAMPANIAS WHERE TIPO = 'manual' AND ESTADO IN ('pendiente', 'enviando') ORDER BY CREADA ASC LIMIT 1`,
      { type: QueryTypes.SELECT }
    );
    if (manual) {
      if (manual.ESTADO === 'pendiente') {
        await sequelize.query(`UPDATE NEWSLETTER_CAMPANIAS SET ESTADO = 'enviando' WHERE ID = :id`, { replacements: { id: manual.ID }, type: QueryTypes.UPDATE });
        manual.ESTADO = 'enviando';
      }
      return [await mandarLoteDeCampania(manual, lote)];
    }

    const resultados: ResultadoTanda[] = [];
    // Primero se genera la diaria de cada idioma: es ahí donde se detecta una revista nueva y se arma la
    // campaña a anunciantes (ver asegurarCampaniaDiaria), que se manda ese mismo tick, antes del lote de
    // la rotación de suscriptores.
    const diarias = [];
    for (const idioma of IDIOMAS) diarias.push(await asegurarCampaniaDiaria(idioma));

    const anunciantes = await sequelize.query<FilaCampania>(
      `SELECT * FROM NEWSLETTER_CAMPANIAS WHERE TIPO = 'anunciantes' AND ESTADO = 'enviando' ORDER BY ID ASC`,
      { type: QueryTypes.SELECT }
    );
    for (const campania of anunciantes) resultados.push(await mandarLoteAnunciantes(campania, Math.max(lote, LOTE_ANUNCIANTES)));

    for (const diaria of diarias) resultados.push(await mandarLoteDeCampania(diaria, lote));
    return resultados;
  } finally {
    tandaEnCurso = false;
  }
};
