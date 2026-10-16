/**
 * Buscador global del sitio (antes search.cgi): empresas/productos, noticias, revistas y categorías
 * de la guía en una sola consulta.
 *
 * Dos correcciones respecto del CGI viejo:
 *  - search.cgi preparaba una consulta contra USUARIOS.BUSCADOR (nombre/descripción de la empresa) pero
 *    nunca leía sus resultados: una empresa que matcheaba por su propio texto pero no tenía ninguna foto
 *    de producto que matcheara no aparecía nunca. Acá se buscan y combinan las dos fuentes.
 *  - $pro y las palabras sueltas iban directo a MATCH()/LIKE sin escapar (inyección SQL). Todo va por
 *    `replacements` de Sequelize.
 */
import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import config from '../config/config';
import { obtenerConfig } from './config.service';
import { urlHttp } from './empresas.service';
import { EmpresaBusqueda, Lang, Pagination, ResultadoBusquedaGlobal } from '../types/search.types';
import { buscarNoticias } from './noticias.service';
import { buscarRevistas } from './revistas.service';
import { buscarCategorias } from './guia.service';

const DESC_COL: Record<Lang, string> = { es: 'DESCRIPT', en: 'DESCRIPT_EN', br: 'DESCRIPT_BR' };
const FOTO_DESC_COL: Record<Lang, string> = { es: 'DESCRIPT', en: 'DESCRIPT_EN', br: 'DESCRIPT_BR' };

const limpio = (v: unknown): string => String(v ?? '').trim();
const pick = (localizado: string | null | undefined, esp: string | null | undefined): string =>
  limpio(localizado) || limpio(esp);
const escapeLike = (s: string) => s.replace(/[\\%_]/g, '\\$&');

// Mismo criterio único de "anunciante activo" que el resto del sitio (home/guia/banners/noticias/ficha/
// panel): ACTIVO_REVISTA=<edición vigente> OR ACTIVO_GUIA=<edición vigente> OR ACTIVO=1. search.cgi usaba
// "ACTIVO <> 0" y "ACTIVO_REVISTA <> 0" (cualquier valor no nulo), pero eso quedó desalineado con el
// resto: se corrige acá para que sea siempre contra la edición vigente / "=1" en todos lados por igual.
const ACTIVA = (revista: number, guia: number) => `(U.ACTIVO = 1 OR U.ACTIVO_REVISTA = ${revista} OR U.ACTIVO_GUIA = ${guia})`;

/** Palabras -> término booleano de MySQL con coincidencia por prefijo ("+martillo*"), igual que la guía. */
const aBooleano = (texto: string): string => {
  const palabras = texto
    .split(/\s+/)
    .filter((w) => w.length > 0)
    .slice(0, 8)
    .map((w) => `+${w.replace(/[+\-<>()~*"@]/g, '')}*`);
  return palabras.join(' ') || texto;
};

const mediaClientes = () => config.media.baseUrl;
const logoUrl = (id: number) => `${mediaClientes()}/clientes/logos/${id}.jpg`;
const fotoUrl = (archivo: string) => `${mediaClientes()}/clientes/fotos/${archivo}`;

interface UsuarioRow {
  ID: number;
  EMPRESA: string | null;
  PAIS: string | null;
  NOPUBLICARUBRO: number | null;
  SINDINAMICA: number | null;
  SITE: string | null;
  D: string | null;
  D_ES: string | null;
}

interface FotoRow {
  CLIENTE: number;
  ARCHIVO: string | null;
  D: string | null;
  D_ES: string | null;
}

/** Empresas cuyo texto propio o el de alguna foto de producto matchea la búsqueda, paginadas por relevancia. */
const buscarEmpresasYProductos = async (
  q: string,
  lang: Lang,
  page: number,
  limit: number
): Promise<{ items: EmpresaBusqueda[]; pagination: Pagination }> => {
  const vacio = { items: [] as EmpresaBusqueda[], pagination: { page: 1, limit, total: 0, totalPages: 0 } };
  const texto = limpio(q).slice(0, 80);
  if (!texto) return vacio;

  const { revista, guia } = await obtenerConfig();
  const activa = ACTIVA(revista ?? 0, guia ?? 0);
  const booleano = aBooleano(texto);
  const comodin = `%${escapeLike(texto)}%`;

  // Fuente 1: fotos de producto cuyo texto matchea (lo único que mostraba search.cgi).
  // Fuente 2: la empresa matchea por su propio nombre/descripción (search.cgi lo buscaba pero no lo mostraba nunca).
  const union = `
    SELECT U.ID AS ID, MATCH (F.BUSCADOR) AGAINST (:booleano IN BOOLEAN MODE) AS score
    FROM FOTOS F JOIN USUARIOS U ON U.ID = F.CLIENTE
    WHERE MATCH (F.BUSCADOR) AGAINST (:booleano IN BOOLEAN MODE)
      AND F.SLIDER = 0 AND F.NOMOSTRAR = 0
      AND (F.FECHAVENCE IS NULL OR F.FECHAVENCE < '1000-01-01' OR F.FECHAVENCE > NOW())
      AND ${activa}
    UNION ALL
    SELECT U.ID AS ID, MATCH (U.BUSCADOR) AGAINST (:booleano IN BOOLEAN MODE) AS score
    FROM USUARIOS U
    WHERE (MATCH (U.BUSCADOR) AGAINST (:booleano IN BOOLEAN MODE) OR U.EMPRESA LIKE :comodin)
      AND ${activa}
  `;
  const replacements = { booleano, comodin, guia: guia ?? 0 };

  const [{ total }] = await sequelize.query<{ total: number }>(
    `SELECT COUNT(*) AS total FROM (SELECT DISTINCT ID FROM (${union}) t) c`,
    { replacements, type: QueryTypes.SELECT }
  );
  if (Number(total) === 0) return vacio;

  const offset = (page - 1) * limit;
  const ids = await sequelize.query<{ ID: number }>(
    `SELECT ID, MAX(score) AS score FROM (${union}) t GROUP BY ID ORDER BY score DESC LIMIT :limit OFFSET :offset`,
    { replacements: { ...replacements, limit, offset }, type: QueryTypes.SELECT }
  );
  const idsClientes = ids.map((r) => r.ID);
  if (idsClientes.length === 0) return vacio;

  const usuariosRows = await sequelize.query<UsuarioRow>(
    `SELECT ID, EMPRESA, PAIS, NOPUBLICARUBRO, SINDINAMICA, SITE, ${DESC_COL[lang]} AS D, DESCRIPT AS D_ES
     FROM USUARIOS WHERE ID IN (:idsClientes)`,
    { replacements: { idsClientes }, type: QueryTypes.SELECT }
  );
  const usuariosPorId = new Map(usuariosRows.map((u) => [u.ID, u]));

  // Foto representativa: preferir una que matcheó la búsqueda; si no hay, la foto por defecto de la empresa.
  const fotoPorCliente = new Map<number, FotoRow>();
  const candidatas = await sequelize.query<FotoRow & { score: number }>(
    `SELECT F.CLIENTE, F.ARCHIVO, F.${FOTO_DESC_COL[lang]} AS D, F.DESCRIPT AS D_ES,
            MATCH (F.BUSCADOR) AGAINST (:booleano IN BOOLEAN MODE) AS score
     FROM FOTOS F
     WHERE F.CLIENTE IN (:idsClientes) AND MATCH (F.BUSCADOR) AGAINST (:booleano IN BOOLEAN MODE)
       AND F.SLIDER = 0 AND F.NOMOSTRAR = 0
       AND (F.FECHAVENCE IS NULL OR F.FECHAVENCE < '1000-01-01' OR F.FECHAVENCE > NOW())
     ORDER BY score DESC`,
    { replacements: { idsClientes, booleano }, type: QueryTypes.SELECT }
  );
  for (const f of candidatas) if (!fotoPorCliente.has(f.CLIENTE)) fotoPorCliente.set(f.CLIENTE, f);
  const faltantes = idsClientes.filter((id) => !fotoPorCliente.has(id));
  if (faltantes.length > 0) {
    const defecto = await sequelize.query<FotoRow>(
      `SELECT CLIENTE, ARCHIVO, ${FOTO_DESC_COL[lang]} AS D, DESCRIPT AS D_ES
       FROM FOTOS WHERE CLIENTE IN (:faltantes) AND FOTODEFECTO = 1 ORDER BY ID`,
      { replacements: { faltantes }, type: QueryTypes.SELECT }
    );
    for (const f of defecto) if (!fotoPorCliente.has(f.CLIENTE)) fotoPorCliente.set(f.CLIENTE, f);
  }

  const items: EmpresaBusqueda[] = idsClientes
    .map((id) => usuariosPorId.get(id))
    .filter((u): u is UsuarioRow => !!u)
    .map((u) => {
      const oculto = Number(u.NOPUBLICARUBRO) === 1;
      const foto = fotoPorCliente.get(u.ID);
      return {
        id: u.ID,
        nombre: limpio(u.EMPRESA),
        pais: limpio(u.PAIS),
        logo: logoUrl(u.ID),
        imagen: !oculto && foto?.ARCHIVO ? fotoUrl(foto.ARCHIVO) : null,
        descripcion: oculto ? '' : foto ? pick(foto.D, foto.D_ES) : pick(u.D, u.D_ES),
        externo: Number(u.SINDINAMICA) === 1 ? urlHttp(u.SITE) : null,
      };
    });

  return { items, pagination: { page, limit, total: Number(total), totalPages: Math.ceil(Number(total) / limit) } };
};

/**
 * Todo lo que puede matchear una búsqueda global: empresas/productos, noticias, revistas y categorías.
 * Cada sección pagina por su cuenta (page/pn/pr), así que se puede pasar a la página 2 de noticias sin
 * perder en qué página de empresas se estaba.
 */
export const buscarGlobal = async (
  q: string,
  lang: Lang,
  op: { page: number; pn: number; pr: number; limit: number }
): Promise<ResultadoBusquedaGlobal> => {
  const texto = limpio(q).slice(0, 80);
  const [empresas, noticias, revistas, categorias] = await Promise.all([
    buscarEmpresasYProductos(texto, lang, op.page, op.limit),
    buscarNoticias(texto, lang, op.pn, op.limit),
    buscarRevistas(texto, lang, op.pr, op.limit),
    buscarCategorias(texto, lang, 6),
  ]);
  return { q: texto, empresas, noticias, revistas, categorias };
};
