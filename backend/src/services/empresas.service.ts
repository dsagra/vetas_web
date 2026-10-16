import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import config from '../config/config';
import { cached, invalidar } from '../utils/cache';
import { obtenerConfig } from './config.service';
import { listarNoticiasDeEmpresa } from './noticias.service';
import { Distribuidor, EmpresaPerfil, Enlace, Lang, ProductoEmpresa, RedId, Ubicacion, VideoEmpresa } from '../types/empresas.types';

const PERFIL_TTL = 5 * 60_000;

// ------------------------------------------------------------------ limpieza de datos

/** Textos con caracteres doble codificados ("WemhÃ¶ner" en vez de "Wemhöner"): se deshace la codificación. */
export const arreglarMojibake = (s: string): string => {
  let out = s;
  for (let i = 0; i < 8 && /[ÃÂ][\u0080-¿]/.test(out); i++) {
    const arreglado = Buffer.from(out, 'latin1').toString('utf8');
    if (arreglado.includes('�')) break; // no era una doble codificación
    out = arreglado;
  }
  return out;
};

const limpio = (v: unknown): string => arreglarMojibake(String(v ?? '')).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** Descripciones: se muestran como texto plano (saltos de línea a párrafos, sin etiquetas). */
export const aParrafos = (v: unknown): string[] =>
  limpio(v)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p\s*>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#\d+|#x[\da-f]+|\w+);/gi, (m, e: string) => {
      if (e[0] === '#') {
        const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) && code > 31 && code < 0x110000 ? String.fromCodePoint(code) : '';
      }
      return ENTIDADES[e.toLowerCase()] ?? m;
    })
    .split(/\n\s*\n|\r\n\s*\r\n/)
    .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean);

/** URL http(s) válida; agrega https:// si falta el esquema. */
export const urlHttp = (raw: unknown): string | null => {
  let v = limpio(raw);
  if (!v || v.toUpperCase() === 'NULL') return null;
  if (!/^https?:\/\//i.test(v)) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return null; // otro esquema (javascript:, etc.)
    v = `https://${v.replace(/^\/+/, '')}`;
  }
  try {
    const u = new URL(v);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
};

/** Redes: el dato puede ser un usuario, una ruta o una URL completa. */
const urlRed = (base: string, raw: unknown): string | null => {
  const v = limpio(raw);
  if (!v) return null;
  if (/^https?:\/\//i.test(v) || /^www\./i.test(v)) return urlHttp(v);
  return urlHttp(base + v.replace(/^\/+/, ''));
};

/** "[49]5221-7702-44" o "+54 11 4803-9650" -> enlace tel: que marca bien en el celular. */
const telefono = (raw: unknown): Enlace | null => {
  const texto = limpio(raw);
  if (!texto) return null;
  const pais = /^\s*\[(\d{1,4})\]/.exec(texto);
  const digitos = texto.replace(/^\s*\[\d{1,4}\]/, '').replace(/[^\d]/g, '');
  const numero = `${pais ? `+${pais[1]}` : texto.trim().startsWith('+') ? '+' : ''}${digitos}`;
  if (digitos.length < 5) return null;
  return { texto, href: `tel:${numero}` };
};

const coordenada = (raw: unknown, max: number): number | null => {
  const n = parseFloat(String(raw ?? '').replace(',', '.'));
  return Number.isFinite(n) && Math.abs(n) <= max ? n : null;
};

const ubicacion = (r: { DIRE?: unknown; CPOSTAL?: unknown; CIUDAD?: unknown; PROV?: unknown; PAIS?: unknown; LAT?: unknown; LON?: unknown }): Ubicacion | null => {
  const dire = limpio(r.DIRE);
  if (!dire) return null;
  const cp = limpio(r.CPOSTAL);
  const texto = [dire, cp ? `(${cp})` : '', limpio(r.CIUDAD), limpio(r.PROV), limpio(r.PAIS)].filter(Boolean).join(' - ');
  let lat = coordenada(r.LAT, 90);
  let lon = coordenada(r.LON, 180);
  if (lat === 0 && lon === 0) lat = lon = null;
  return { texto, lat, lon };
};

/** ID de YouTube desde el valor guardado (a veces es una URL completa). */
export const idYoutube = (raw: unknown): string | null => {
  const v = limpio(raw);
  if (/^[\w-]{11}$/.test(v)) return v;
  const m = /(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/.exec(v);
  return m ? m[1] : null;
};

// ------------------------------------------------------------------ consultas

const LANG = {
  es: { desc: 'DESCRIPT', desc2: 'DESCRIPT_2', rubro: 'RUBRO_ES', videoTit: 'TITULO_SP', tipo: 'es' },
  en: { desc: 'DESCRIPT_EN', desc2: 'DESCRIPT_2EN', rubro: 'RUBRO_EN', videoTit: 'TITULO_EN', tipo: 'en' },
  br: { desc: 'DESCRIPT_BR', desc2: 'DESCRIPT_2BR', rubro: 'RUBRO_BR', videoTit: 'TITULO_BR', tipo: 'br' },
} as const;

interface UsuarioRow {
  ID: number;
  EMPRESA: string | null;
  DIRE: string | null;
  CIUDAD: string | null;
  CPOSTAL: string | null;
  PAIS: string | null;
  TEL: string | null;
  SITE: string | null;
  PROV: string | null;
  LAT: string | null;
  LON: string | null;
  ACTIVO: number | null;
  ACTIVO_REVISTA: number | null;
  ACTIVO_GUIA: number | null;
  D1: string | null;
  D2: string | null;
  D_ES: string | null;
  D2_ES: string | null;
  TWITTER: string | null;
  FACEBOOK: string | null;
  INSTAGRAM: string | null;
  WHATSAPP: string | null;
  LINKEDIN: string | null;
  TIKTOK: string | null;
  YOUTUBE: string | null;
  EXTRAS: string | null;
  INF: number | null;
}

/** Columnas de USUARIOS necesarias; se evita BUSCADOR (texto enorme de búsqueda). */
const USUARIO_COLS = `ID, EMPRESA, DIRE, CIUDAD, CPOSTAL, PAIS, TEL, SITE, PROV, LAT, LON, ACTIVO, ACTIVO_REVISTA, ACTIVO_GUIA,
  TWITTER, FACEBOOK, INSTAGRAM, WHATSAPP, LINKEDIN, TIKTOK, YOUTUBE, EXTRAS, INF`;

/** Criterio ÚNICO de "anunciante activo" para todo el sitio (ficha, sitemap, formulario de contacto, guía,
 *  buscador, banners, destacados de la home, noticias, panel del anunciante): ACTIVO_REVISTA = <edición
 *  vigente de la revista VETAS> OR ACTIVO_GUIA = <edición vigente de la guía> OR ACTIVO=1. Tanto
 *  ACTIVO_REVISTA como ACTIVO_GUIA se comparan contra la edición actual (CONFIG.REVISTA/CONFIG.GUIA), no
 *  contra "distinto de cero": un cliente que apareció en una revista o guía vieja y nunca se renovó no
 *  tiene que figurar como activo hoy. Mismo criterio que ACTIVA_EN_GUIA en guia.service.ts (y
 *  home/search/banners/noticias.service.ts), solo que expuesto como función para reusarlo fuera de una
 *  condición armada a mano en SQL. Cuando el anunciante deja de estar activo, todo lo público deja de
 *  mostrarlo (ficha, noticias, banners, destacados) — lo único que le sigue funcionando es su propio
 *  panel, para que pueda ver sus datos y ponerse al día.
 */
export const activoEnUltimaEdicion = async (
  u: Pick<UsuarioRow, 'ACTIVO' | 'ACTIVO_REVISTA' | 'ACTIVO_GUIA'>
): Promise<boolean> => {
  if (Number(u.ACTIVO) === 1) return true;
  const { revista, guia } = await obtenerConfig();
  return (revista != null && Number(u.ACTIVO_REVISTA) === revista) || (guia != null && Number(u.ACTIVO_GUIA) === guia);
};

const mediaFotos = () => `${config.media.baseUrl}/clientes/fotos`;
const logoUrl = (id: number) => `${config.media.baseUrl}/clientes/logos/${id}.jpg`;
const fotoUrl = (id: number, archivo: string | null) => `${mediaFotos()}/${limpio(archivo) || `${id}.jpg`}`;

/**
 * Campos extra del formulario que carga cada cliente (HTML de la base). Se filtran las etiquetas y atributos
 * permitidos. Si la librería de saneado no está instalada, se omiten (nunca se inserta HTML sin filtrar).
 */
const sanearExtras = async (html: string | null): Promise<string> => {
  const fuente = limpio(html);
  if (!fuente) return '';
  try {
    const sanitize = (await import('sanitize-html')).default;
    return sanitize(fuente, {
      allowedTags: ['div', 'span', 'p', 'br', 'label', 'input', 'select', 'option', 'textarea', 'small', 'b', 'strong', 'i', 'em', 'fieldset', 'legend'],
      allowedAttributes: {
        '*': ['class', 'id'],
        label: ['for'],
        input: ['type', 'name', 'value', 'placeholder', 'required', 'maxlength', 'checked', 'min', 'max'],
        select: ['name', 'required', 'multiple'],
        option: ['value', 'selected'],
        textarea: ['name', 'placeholder', 'required', 'rows', 'maxlength'],
      },
      allowedSchemes: [],
      transformTags: { input: (tag: string, attribs: Record<string, string>) => ({ tagName: tag, attribs: ['text', 'email', 'tel', 'number', 'radio', 'checkbox', 'date'].includes(attribs.type) ? attribs : { ...attribs, type: 'text' } }) },
    });
  } catch (error) {
    console.warn('sanitize-html no disponible: se omiten los campos extra del formulario:', (error as Error).message);
    return '';
  }
};

const construirPerfil = async (id: number, lang: Lang, vistaPrevia: boolean): Promise<EmpresaPerfil | null> => {
  const L = LANG[lang];
  const [u] = await sequelize.query<UsuarioRow>(
    `SELECT ${USUARIO_COLS}, ${L.desc} AS D1, ${L.desc2} AS D2, DESCRIPT AS D_ES, DESCRIPT_2 AS D2_ES FROM USUARIOS WHERE ID = :id`,
    { replacements: { id }, type: QueryTypes.SELECT }
  );
  if (!u) return null;

  const activo = vistaPrevia || (await activoEnUltimaEdicion(u));
  const nombre = limpio(u.EMPRESA);
  const base: EmpresaPerfil = {
    id,
    nombre,
    activo,
    logo: logoUrl(id),
    descripcion: [],
    descripcionOriginal: false,
    pais: limpio(u.PAIS),
    ciudad: limpio(u.CIUDAD),
    ubicacion: null,
    contacto: { web: null, telefono: null, whatsapp: null, redes: [] },
    formulario: { abierto: Number(u.INF) === 1, extrasHtml: '' },
    hero: { video: null, slider: [] },
    rubros: [],
    productos: [],
    videos: [],
    noticias: [],
    distribuidores: [],
  };
  // Un cliente inactivo solo muestra su nombre, igual que hoy
  if (!activo) return { ...base, pais: '', ciudad: '' };

  const [fotos, videos, noticias, distribuidores, extrasHtml] = await Promise.all([
    sequelize.query<{ ID: number; ARCHIVO: string | null; SLIDER: number | null; RUBRO: number | null; D: string | null; D_ES: string | null; VIDEO: string | null; CATALOGO: string | null; RUBRO_L: string | null; RUBRO_ES: string | null; DESTACADO: number | null }>(
      `SELECT F.ID, F.ARCHIVO, F.SLIDER, F.RUBRO, F.${L.desc} AS D, F.DESCRIPT AS D_ES, F.VIDEO, F.CATALOGO, F.DESTACADO,
              R.${L.rubro} AS RUBRO_L, R.RUBRO_ES
       FROM FOTOS F LEFT JOIN RUBROS_NUEVO R ON R.ID = F.RUBRO
       WHERE F.CLIENTE = :id AND (F.SLIDER = 1 OR (F.SLIDER <> 1 AND F.FOTODEFECTO <> 1
             AND (F.FECHAVENCE IS NULL OR F.FECHAVENCE < '1000-01-01' OR F.FECHAVENCE > NOW())))
       ORDER BY F.SLIDER DESC, F.ORDEN, F.ID`,
      { replacements: { id }, type: QueryTypes.SELECT }
    ),
    sequelize.query<{ VIDEO: string | null; PORTADA: number; T_L: string | null; T_ES: string | null }>(
      `SELECT VIDEO, PORTADA, ${L.videoTit} AS T_L, TITULO_SP AS T_ES FROM VIDEOS WHERE CLIENTE = :id AND TIPO = 0 ORDER BY PORTADA DESC, ID`,
      { replacements: { id }, type: QueryTypes.SELECT }
    ),
    listarNoticiasDeEmpresa(id, lang, 10),
    sequelize.query<{ ID: number; EMPRESA: string | null; PAIS: string | null; SITE: string | null; EMAIL: string | null; TEL: string | null; DIRE: string | null; CPOSTAL: string | null; CIUDAD: string | null; PROV: string | null; LAT: string | null; LON: string | null; TIPO: string | null }>(
      `SELECT U.ID, U.EMPRESA, U.PAIS, U.SITE, U.EMAIL, U.TEL, U.DIRE, U.CPOSTAL, U.CIUDAD, U.PROV, U.LAT, U.LON, T.${L.tipo} AS TIPO
       FROM DISTRIBUIDORES D JOIN USUARIOS U ON U.ID = D.ID_CLIENTE_DIST JOIN DISTRIBUIDORES_TIPO T ON T.ID = D.TIPO_DISTRIBUIDOR
       WHERE D.ID_CLIENTE = :id ORDER BY U.PAIS, U.EMPRESA`,
      { replacements: { id }, type: QueryTypes.SELECT }
    ),
    sanearExtras(u.EXTRAS),
  ]);

  // Descripción: la del idioma pedido o, si no existe, la original (se avisa en pantalla)
  const d1 = aParrafos(u.D1);
  const d2 = aParrafos(u.D2);
  if (d1.length + d2.length > 0) {
    base.descripcion = [...d1, ...d2];
  } else {
    base.descripcion = [...aParrafos(u.D_ES), ...aParrafos(u.D2_ES)];
    base.descripcionOriginal = base.descripcion.length > 0 && lang !== 'es';
  }

  base.ubicacion = ubicacion(u);
  base.formulario.extrasHtml = extrasHtml;
  base.contacto = {
    web: urlHttp(u.SITE) ? limpio(u.SITE).replace(/^https?:\/\//i, '').replace(/\/$/, '') : null,
    telefono: telefono(u.TEL),
    whatsapp: limpio(u.WHATSAPP).replace(/\D/g, '') || null,
    redes: (
      [
        ['facebook', urlRed('https://www.facebook.com/', u.FACEBOOK)],
        ['instagram', urlRed('https://www.instagram.com/', u.INSTAGRAM)],
        ['youtube', urlRed('https://www.youtube.com/', u.YOUTUBE)],
        ['linkedin', urlRed('https://www.linkedin.com/', u.LINKEDIN)],
        ['tiktok', urlRed('https://www.tiktok.com/@', limpio(u.TIKTOK).replace(/^@/, ''))],
        ['twitter', urlRed('https://www.twitter.com/', u.TWITTER)],
      ] as [RedId, string | null][]
    )
      .filter((r): r is [RedId, string] => r[1] !== null)
      .map(([id, href]) => ({ id, href })),
  };

  // Video de portada o, si no hay, fotos del slider
  const videosOk = videos.map((v) => ({ id: idYoutube(v.VIDEO), portada: Number(v.PORTADA) === 1, titulo: limpio(v.T_L) || limpio(v.T_ES) })).filter((v): v is { id: string; portada: boolean; titulo: string } => v.id !== null);
  const portada = videosOk.find((v) => v.portada);
  base.hero.video = portada ? portada.id : null;
  base.videos = videosOk.filter((v) => !v.portada).map<VideoEmpresa>((v) => ({ id: v.id, titulo: v.titulo }));
  if (!portada) {
    base.hero.slider = fotos.filter((f) => Number(f.SLIDER) === 1).map((f) => fotoUrl(f.ID, f.ARCHIVO));
  }

  const productos = fotos
    .filter((f) => Number(f.SLIDER) !== 1)
    .map<ProductoEmpresa>((f) => ({
      id: f.ID,
      imagen: fotoUrl(f.ID, f.ARCHIVO),
      rubroId: f.RUBRO,
      rubro: limpio(f.RUBRO_L) || limpio(f.RUBRO_ES),
      descripcion: limpio(f.D) || limpio(f.D_ES),
      video: idYoutube(f.VIDEO),
      catalogo: urlHttp(f.CATALOGO),
      destacado: Number(f.DESTACADO) === 1,
    }))
    // Los destacados van primero (orden estable: dentro de cada grupo se mantiene el ORDEN de siempre).
    .sort((a, b) => Number(b.destacado) - Number(a.destacado));
  base.productos = productos;
  const porRubro = new Map<number, { id: number; nombre: string; cantidad: number }>();
  for (const p of productos) {
    // Un producto "Sin categorizar" (sin rubro asignado en el panel) sí se muestra en la ficha (ver el
    // WHERE de arriba, ya no exige R.ID IS NOT NULL), pero no le arma su propio chip de filtro vacío:
    // solo aparece agrupado bajo "Todos".
    if (!p.rubroId) continue;
    const r = porRubro.get(p.rubroId) ?? { id: p.rubroId, nombre: p.rubro, cantidad: 0 };
    r.cantidad++;
    porRubro.set(p.rubroId, r);
  }
  base.rubros = [...porRubro.values()];

  base.noticias = noticias;
  base.distribuidores = distribuidores.map<Distribuidor>((d) => {
    const web = urlHttp(d.SITE);
    return {
      id: d.ID,
      nombre: limpio(d.EMPRESA),
      pais: limpio(d.PAIS),
      tipo: limpio(d.TIPO),
      web: web ? { texto: limpio(d.SITE).replace(/^https?:\/\//i, '').replace(/\/$/, ''), href: web } : null,
      email: /^[^\s@]+@[^\s@]+$/.test(limpio(d.EMAIL)) ? limpio(d.EMAIL) : null,
      telefono: telefono(d.TEL),
      ubicacion: ubicacion(d),
    };
  });
  return base;
};

/** Perfil público de una empresa. La vista previa (`preview`) muestra también a las inactivas y no se guarda en caché. */
export const obtenerPerfil = (id: number, lang: Lang, vistaPrevia = false): Promise<EmpresaPerfil | null> =>
  vistaPrevia ? construirPerfil(id, lang, true) : cached(`empresa:${id}:${lang}`, PERFIL_TTL, () => construirPerfil(id, lang, false));

/** Sitio web de la empresa (para la redirección que cuenta el clic). */
export const sitioDeEmpresa = (id: number): Promise<string | null> =>
  cached(`empresa:sitio:${id}`, 10 * 60_000, async () => {
    const [u] = await sequelize.query<{ SITE: string | null }>('SELECT SITE FROM USUARIOS WHERE ID = :id', {
      replacements: { id },
      type: QueryTypes.SELECT,
    });
    return u ? urlHttp(u.SITE) : null;
  });

/** ¿Existe la empresa? (evita crear filas de estadísticas para IDs inventados) */
export const existeEmpresa = (id: number): Promise<boolean> =>
  cached(`empresa:existe:${id}`, 10 * 60_000, async () => {
    const [u] = await sequelize.query<{ ID: number }>('SELECT ID FROM USUARIOS WHERE ID = :id', { replacements: { id }, type: QueryTypes.SELECT });
    return !!u;
  });

/** Datos mínimos para el formulario: si la empresa está activa (columna CLIENTE de EMAILSCLI) */
export const estadoEmpresa = async (id: number): Promise<{ existe: boolean; activo: boolean }> => {
  const [u] = await sequelize.query<Pick<UsuarioRow, 'ACTIVO' | 'ACTIVO_REVISTA' | 'ACTIVO_GUIA'>>(
    'SELECT ACTIVO, ACTIVO_REVISTA, ACTIVO_GUIA FROM USUARIOS WHERE ID = :id',
    { replacements: { id }, type: QueryTypes.SELECT }
  );
  return u ? { existe: true, activo: await activoEnUltimaEdicion(u) } : { existe: false, activo: false };
};

/** Se llama después de que un anunciante edita su ficha desde el panel: saca el perfil (los 3 idiomas)
 *  y el dato de sitio web de la caché, para que el cambio se vea al instante y no haya que esperar el TTL. */
export const invalidarPerfilCache = (id: number): void => {
  for (const lang of ['es', 'en', 'br'] as const) invalidar(`empresa:${id}:${lang}`);
  invalidar(`empresa:sitio:${id}`);
};

/** Empresas activas (id y nombre), para el sitemap. No tiene sentido indexar la ficha de una empresa
 *  inactiva: construirPerfil la muestra en blanco (ver el "if (!activo)" de arriba), así que tampoco debe
 *  aparecer acá — mismo criterio que activoEnUltimaEdicion (ACTIVO_REVISTA y ACTIVO_GUIA contra la
 *  edición vigente de cada una). */
export const listarEmpresasActivas = (): Promise<{ id: number; nombre: string }[]> =>
  cached('empresas:activas', 30 * 60_000, async () => {
    const { revista, guia } = await obtenerConfig();
    const rows = await sequelize.query<{ ID: number; EMPRESA: string | null }>(
      `SELECT ID, EMPRESA FROM USUARIOS
       WHERE (ACTIVO = 1 OR ACTIVO_REVISTA = :revista OR ACTIVO_GUIA = :guia) AND EMPRESA IS NOT NULL AND EMPRESA <> ''
       ORDER BY ID`,
      { replacements: { revista: revista ?? 0, guia: guia ?? 0 }, type: QueryTypes.SELECT }
    );
    return rows.map((r) => ({ id: Number(r.ID), nombre: limpio(r.EMPRESA) })).filter((r) => r.nombre !== '');
  });
