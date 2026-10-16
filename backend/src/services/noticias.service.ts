import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import config from '../config/config';
import { cached } from '../utils/cache';
import { obtenerConfig } from './config.service';
import { Lang, Noticia, NoticiaResumen, NoticiaRecomendada, FuenteVisita, ModuloOrigen } from '../types/noticias.types';
import { Doc, Index, buildIndex, recomendar, vecinas } from '../utils/similarity';

// Mismas condiciones de publicación que usan los CGI
const PUBLICADA = 'PUBLICADA=0 AND ESPECIAL=0 AND NOESP=0';

// El criterio de "anunciante activo" tiene que ser el mismo en todos lados (guía, buscador, banners,
// destacados de la home, panel): activa por revista, por la edición vigente de la guía, o por el flag
// ACTIVO — ver activoEnUltimaEdicion en empresas.service.ts. Acá no se puede reusar esa función tal cual
// porque hace falta como fragmento de SQL (para no traer de la base lo que después se descarta en JS), pero
// es la misma condición. Una noticia sin cliente asociado (ID_CLIENTE 0/NULL, redactada por VETAS, no por un
// anunciante) nunca se filtra por esto: no hay "anunciante activo" que evaluar.
const NOTICIA_VISIBLE = (revista: number, guia: number) =>
  `(ID_CLIENTE IS NULL OR ID_CLIENTE = 0 OR EXISTS (
      SELECT 1 FROM USUARIOS U WHERE U.ID = ID_CLIENTE AND (U.ACTIVO_REVISTA = ${revista} OR U.ACTIVO_GUIA = ${guia} OR U.ACTIVO = 1)
    ))`;

const LIST_TTL = 60_000;
const DETAIL_TTL = 60_000;
const RELATED_TTL = 10 * 60_000;
const CORPUS_LIMIT = 600;

const COLS: Record<Lang, { titulo: string; copete: string; nota: string }> = {
  es: { titulo: 'TITULO', copete: 'COPETE', nota: 'NOTA' },
  en: { titulo: 'TITULO_EN', copete: 'COPETE_EN', nota: 'NOTA_EN' },
  br: { titulo: 'TITULO_BR', copete: 'COPETE_BR', nota: 'NOTA_BR' },
};

const CONTADOR_COL: Record<FuenteVisita, string> = {
  web: 'CONTADOR',
  newsletter: 'NEWSLETTER',
  facebook: 'FACEBOOK',
  otra: 'OTRA',
  search: 'SEARCH',
};

interface NotaRow {
  ID: number;
  FECHA_NOTA: string | null;
  ID_CLIENTE: number | null;
  FUENTE: string | null;
  TITULO: string | null;
  COPETE: string | null;
  NOTA: string | null;
  TITULO_L: string | null;
  COPETE_L: string | null;
  NOTA_L: string | null;
}

interface FotoRow {
  ID: number;
  ID_NOTAS: number;
  FOTO: string;
}

const fotosBase = () => `${config.media.baseUrl}/notas/fotos`;
const fotoUrl = (notaId: number, f: FotoRow) => `${fotosBase()}/${notaId}_${f.ID}_${f.FOTO}`;
const fotoDefault = (notaId: number) => `${fotosBase()}/${notaId}_1.jpg`;

/** Selecciona las columnas del idioma pedido, con las de español como respaldo. */
const selectNota = (lang: Lang, withBody: boolean) => {
  const c = COLS[lang];
  return `ID, DATE_FORMAT(FECHANOT, '%Y-%m-%d') AS FECHA_NOTA, ID_CLIENTE, FUENTE,
    TITULO, COPETE, ${c.titulo} AS TITULO_L, ${c.copete} AS COPETE_L
    ${withBody ? `, NOTA, ${c.nota} AS NOTA_L` : ''}`;
};

const pick = (localized: string | null, fallback: string | null) =>
  localized && localized !== '' ? localized : fallback || '';

const toResumen = (r: NotaRow, foto: string): NoticiaResumen => ({
  id: r.ID,
  titulo: pick(r.TITULO_L, r.TITULO),
  copete: pick(r.COPETE_L, r.COPETE),
  fecha: r.FECHA_NOTA && r.FECHA_NOTA !== '0000-00-00' ? r.FECHA_NOTA : null,
  imagen: foto,
});

const fotosDe = async (ids: number[]): Promise<Map<number, FotoRow[]>> => {
  const map = new Map<number, FotoRow[]>();
  if (ids.length === 0) return map;
  const rows = await sequelize.query<FotoRow>(
    'SELECT ID, ID_NOTAS, FOTO FROM NOTAS_FOTOS WHERE ID_NOTAS IN (:ids) AND SLIDER=0 ORDER BY ID',
    { replacements: { ids }, type: QueryTypes.SELECT }
  );
  for (const r of rows) {
    const list = map.get(r.ID_NOTAS) || [];
    list.push(r);
    map.set(r.ID_NOTAS, list);
  }
  return map;
};

const resumenes = async (rows: NotaRow[]): Promise<NoticiaResumen[]> => {
  const fotos = await fotosDe(rows.map((r) => r.ID));
  return rows.map((r) => {
    const first = fotos.get(r.ID)?.[0];
    return toResumen(r, first ? fotoUrl(r.ID, first) : fotoDefault(r.ID));
  });
};

/** Últimas noticias publicadas de una empresa (con su foto), en el idioma pedido. */
export const listarNoticiasDeEmpresa = async (idEmpresa: number, lang: Lang, limit = 10): Promise<NoticiaResumen[]> => {
  const rows = await sequelize.query<NotaRow>(
    `SELECT ${selectNota(lang, false)} FROM NOTAS WHERE ${PUBLICADA} AND ID_CLIENTE=:id
     ORDER BY FECHANOT DESC, ID DESC LIMIT :limit`,
    { replacements: { id: idEmpresa, limit }, type: QueryTypes.SELECT }
  );
  return resumenes(rows);
};

/** `soloHome` filtra además por HOMEPAGE=0 — la usa exclusivamente la home ("últimas noticias"). Igual que
 *  PUBLICADA, HOMEPAGE sigue la convención invertida del CGI viejo: 0 = sí aparece en la home. El archivo
 *  general de noticias (page normal) NO filtra por esto: ahí va todo lo publicado, no solo lo "de home". */
export const listarNoticias = (lang: Lang, page: number, limit: number, soloHome = false) =>
  cached(`noticias:list:${lang}:${page}:${limit}:${soloHome ? 'home' : 'todas'}`, LIST_TTL, async () => {
    const { revista, guia } = await obtenerConfig();
    const where = `${soloHome ? `${PUBLICADA} AND HOMEPAGE=0` : PUBLICADA} AND ${NOTICIA_VISIBLE(revista ?? 0, guia ?? 0)}`;
    const offset = (page - 1) * limit;
    const [{ total }] = await sequelize.query<{ total: number }>(
      `SELECT COUNT(*) AS total FROM NOTAS WHERE ${where}`,
      { type: QueryTypes.SELECT }
    );
    const rows = await sequelize.query<NotaRow>(
      `SELECT ${selectNota(lang, false)} FROM NOTAS WHERE ${where}
       ORDER BY FECHANOT DESC, ID DESC LIMIT :limit OFFSET :offset`,
      { replacements: { limit, offset }, type: QueryTypes.SELECT }
    );
    return {
      items: await resumenes(rows),
      pagination: { page, limit, total: Number(total), totalPages: Math.ceil(Number(total) / limit) },
    };
  });

/** Noticias publicadas cuyo título o copete (en cualquier idioma) contiene alguna de las palabras buscadas. */
export const buscarNoticias = async (q: string, lang: Lang, page: number, limit: number) => {
  const texto = q.trim().slice(0, 80);
  if (!texto) return { items: [] as NoticiaResumen[], pagination: { page: 1, limit, total: 0, totalPages: 0 } };

  const c = COLS[lang];
  const palabras = texto
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8);
  const replacements: Record<string, unknown> = {};
  const grupos = palabras.map((w, i) => {
    replacements[`w${i}`] = `%${w.replace(/[\\%_]/g, '\\$&')}%`;
    return `TITULO LIKE :w${i} OR COPETE LIKE :w${i} OR ${c.titulo} LIKE :w${i} OR ${c.copete} LIKE :w${i}`;
  });
  if (grupos.length === 0) return { items: [] as NoticiaResumen[], pagination: { page: 1, limit, total: 0, totalPages: 0 } };
  const { revista, guia } = await obtenerConfig();
  const where = `${PUBLICADA} AND ${NOTICIA_VISIBLE(revista ?? 0, guia ?? 0)} AND (${grupos.join(' OR ')})`;

  const offset = (page - 1) * limit;
  const [{ total }] = await sequelize.query<{ total: number }>(
    `SELECT COUNT(*) AS total FROM NOTAS WHERE ${where}`,
    { replacements, type: QueryTypes.SELECT }
  );
  const rows = await sequelize.query<NotaRow>(
    `SELECT ${selectNota(lang, false)} FROM NOTAS WHERE ${where} ORDER BY FECHANOT DESC, ID DESC LIMIT :limit OFFSET :offset`,
    { replacements: { ...replacements, limit, offset }, type: QueryTypes.SELECT }
  );
  return {
    items: await resumenes(rows),
    pagination: { page, limit, total: Number(total), totalPages: Math.ceil(Number(total) / limit) },
  };
};

interface CorpusRow {
  ID: number;
  FECHA_NOTA: string | null;
  TITULO: string | null;
  COPETE: string | null;
  TITULO_L: string | null;
  COPETE_L: string | null;
  VISITAS: number;
  SLIDER: number;
}

/** Notas publicadas (sin el cuerpo) con su índice de similitud; se reconstruye cada 10 minutos. */
const corpus = (lang: Lang): Promise<Index> =>
  cached(`noticias:corpus:${lang}`, RELATED_TTL, async () => {
    const c = COLS[lang];
    const { revista, guia } = await obtenerConfig();
    const rows = await sequelize.query<CorpusRow>(
      `SELECT ID, DATE_FORMAT(FECHANOT, '%Y-%m-%d') AS FECHA_NOTA, TITULO, COPETE,
              ${c.titulo} AS TITULO_L, ${c.copete} AS COPETE_L, COALESCE(CONTADOR, 0) AS VISITAS, SLIDER
       FROM NOTAS WHERE ${PUBLICADA} AND ${NOTICIA_VISIBLE(revista ?? 0, guia ?? 0)} ORDER BY FECHANOT DESC, ID DESC LIMIT ${CORPUS_LIMIT}`,
      { type: QueryTypes.SELECT }
    );
    const docs: Doc[] = rows.map((r) => ({
      id: r.ID,
      fecha: r.FECHA_NOTA && r.FECHA_NOTA !== '0000-00-00' ? r.FECHA_NOTA : null,
      titulo: pick(r.TITULO_L, r.TITULO),
      copete: pick(r.COPETE_L, r.COPETE),
      visitas: Number(r.VISITAS) || 0,
      slider: r.SLIDER === 1,
    }));
    return buildIndex(docs, lang);
  });

/** Recomendaciones (tema, popular, reciente) y vecinas cronológicas; deterministas para todos los lectores. */
const seguirLeyendo = (id: number, titulo: string, copete: string, lang: Lang) =>
  cached(`noticias:seguir:${lang}:${id}`, RELATED_TTL, async () => {
    const index = await corpus(lang);
    const recs = recomendar(index, { id, titulo, copete }, new Date());
    const fotos = await fotosDe(recs.map((r) => r.doc.id));
    const relacionadas: NoticiaRecomendada[] = recs.map(({ doc, motivo }) => {
      const first = fotos.get(doc.id)?.[0];
      return {
        id: doc.id,
        titulo: doc.titulo,
        copete: doc.copete,
        fecha: doc.fecha,
        imagen: first ? fotoUrl(doc.id, first) : fotoDefault(doc.id),
        motivo,
      };
    });
    const { anterior, siguiente } = vecinas(index.docs, id);
    return {
      relacionadas,
      anterior: anterior ? { id: anterior.id, titulo: anterior.titulo } : null,
      siguiente: siguiente ? { id: siguiente.id, titulo: siguiente.titulo } : null,
    };
  });

export const obtenerNoticia = async (id: number, lang: Lang): Promise<Noticia | null> => {
  const base = await cached(`noticias:detail:${lang}:${id}`, DETAIL_TTL, async () => {
    const { revista, guia } = await obtenerConfig();
    const [row] = await sequelize.query<NotaRow>(
      `SELECT ${selectNota(lang, true)} FROM NOTAS WHERE ${PUBLICADA} AND ${NOTICIA_VISIBLE(revista ?? 0, guia ?? 0)} AND ID=:id`,
      { replacements: { id }, type: QueryTypes.SELECT }
    );
    if (!row) return null;
    const fotos = (await fotosDe([id])).get(id) || [];
    const urls = fotos.map((f) => fotoUrl(id, f));
    return {
      ...toResumen(row, urls[0] || fotoDefault(id)),
      nota: pick(row.NOTA_L, row.NOTA),
      fuente: row.FUENTE,
      empresa:
        row.ID_CLIENTE && row.ID_CLIENTE !== 0
          ? { id: row.ID_CLIENTE, logo: `${config.media.baseUrl}/clientes/logos/${row.ID_CLIENTE}.jpg` }
          : null,
      galeria: urls,
    };
  });
  if (!base) return null;

  const seguir = await seguirLeyendo(id, base.titulo, base.copete, lang);
  return { ...base, ...seguir };
};

export type ResultadoClic = 'registrado' | 'sin-tabla' | 'error' | 'omitido';

/** Incremento atómico (no pierde visitas simultáneas). `existe` es false si la nota no existe. */
export const registrarVisita = async (
  id: number,
  fuente: FuenteVisita,
  origen?: { desde: number; modulo: ModuloOrigen; lang: Lang }
): Promise<{ existe: boolean; clic: ResultadoClic }> => {
  const col = CONTADOR_COL[fuente];
  const [, affected] = await sequelize.query(
    `UPDATE NOTAS SET ${col} = COALESCE(${col}, 0) + 1 WHERE ${PUBLICADA} AND ID=:id`,
    { replacements: { id }, type: QueryTypes.UPDATE }
  );
  if (!(affected > 0)) return { existe: false, clic: 'omitido' };
  const clic = origen ? await registrarClicRelacionada(origen.desde, id, origen.modulo, origen.lang) : 'omitido';
  return { existe: true, clic };
};

// El detalle por módulo va a una tabla opcional (sql/create_notas_relacionadas_clicks.sql).
// Si no existe, se avisa y se reintenta al minuto: nunca debe fallar la visita por esto.
let clicsDeshabilitadosHasta = 0;

const registrarClicRelacionada = async (
  desde: number,
  destino: number,
  modulo: ModuloOrigen,
  lang: Lang
): Promise<ResultadoClic> => {
  if (Date.now() < clicsDeshabilitadosHasta) return 'sin-tabla';
  try {
    await sequelize.query(
      'INSERT INTO NOTAS_RELACIONADAS_CLICKS (ID_ORIGEN, ID_DESTINO, MODULO, IDIOMA) VALUES (:desde, :destino, :modulo, :lang)',
      { replacements: { desde, destino, modulo, lang }, type: QueryTypes.INSERT }
    );
    return 'registrado';
  } catch (error) {
    const original = (error as { original?: { code?: string; sqlMessage?: string } }).original;
    if (original?.code === 'ER_NO_SUCH_TABLE') {
      clicsDeshabilitadosHasta = Date.now() + 60_000;
      console.warn('NOTAS_RELACIONADAS_CLICKS no existe en esta base: no se registran clics por módulo.');
      return 'sin-tabla';
    }
    console.error('No se pudo registrar el clic de relacionada:', original?.code, original?.sqlMessage ?? error);
    return 'error';
  }
};
