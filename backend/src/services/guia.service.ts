/**
 * Guía Internacional de la Industria Maderera.
 *
 * El árbol de rubros vive en RUBROS_NUEVO, con una jerarquía de 3 niveles codificada en CODIGO:
 *   "01.000" familia (nivel 1, se ve en /guia)
 *   "01.100" subcategoría (nivel 2, se ve en /guia y tiene su propia página de resultados)
 *   "01.101" producto puntual (nivel 3, solo aparece como filtro dentro de una subcategoría)
 * Cada nivel hijo comparte el prefijo de su padre, así que alcanza con CODIGO LIKE 'prefijo%'.
 *
 * Qué empresa aparece en cada rubro sale de CLIRUB (a qué rubros se anotó el cliente al registrarse),
 * NO de FOTOS.RUBRO (que es la categoría de cada foto de producto, usada en la ficha de la empresa).
 * "Activa en la guía" es ACTIVO_REVISTA=<edición vigente> OR ACTIVO_GUIA=<edición vigente> OR ACTIVO=1:
 * tanto ACTIVO_REVISTA como ACTIVO_GUIA se comparan contra la edición actual (CONFIG.REVISTA/CONFIG.GUIA),
 * no "distinto de cero".
 */
import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import config from '../config/config';
import { cached, invalidar } from '../utils/cache';
import { obtenerConfig } from './config.service';
import { urlHttp } from './empresas.service';
import {
  CategoriaGuia,
  EmpresaGuia,
  FiltroPais,
  FiltroProducto,
  Lang,
  NivelRubro,
  ResultadosGuia,
  RubroArbol,
} from '../types/guia.types';

const ARBOL_TTL = 15 * 60_000;
const RESULTADOS_TTL = 5 * 60_000;

const RUBRO_COL: Record<Lang, string> = { es: 'RUBRO_ES', en: 'RUBRO_EN', br: 'RUBRO_BR' };
const DESC_COL: Record<Lang, string> = { es: 'DESCRIPT', en: 'DESCRIPT_EN', br: 'DESCRIPT_BR' };
const FOTO_DESC_COL: Record<Lang, string> = { es: 'DESCRIPT', en: 'DESCRIPT_EN', br: 'DESCRIPT_BR' };

const ACTIVA_EN_GUIA = (revista: number, guia: number) => `(U.ACTIVO_REVISTA = ${revista} OR U.ACTIVO_GUIA = ${guia} OR U.ACTIVO = 1)`;

// Algunos rubros marcados SALE_EN_GUIA=1 tienen CODIGO NULL o vacío en la base real (no siguen la
// jerarquía "01.000"/"01.100"/"01.101"); se tratan como nivel 3 (no forman parte del árbol) en vez de
// romper la página.
const nivelDe = (codigo: string | null): NivelRubro => {
  const c = (codigo ?? '').trim();
  if (!c) return 3;
  if (c.endsWith('000')) return 1;
  if (c.endsWith('00')) return 2;
  return 3;
};

/** Prefijo que agrupa a los hijos de este rubro (para armar el LIKE 'prefijo%'). */
const prefijoPropio = (codigo: string | null, nivel: NivelRubro): string => {
  const c = (codigo ?? '').trim();
  if (nivel === 1) return c.slice(0, -3) || c;
  if (nivel === 2) return c.slice(0, -2);
  return c;
};

const limpio = (v: unknown): string => String(v ?? '').trim();
const pick = (localizado: string | null | undefined, esp: string | null | undefined): string =>
  limpio(localizado) || limpio(esp);

// ------------------------------------------------------------------ árbol de categorías

interface RubroRow {
  ID: number;
  CODIGO: string;
  NOMBRE: string;
}

/** Todos los rubros de la guía, y qué cliente está anotado en cada uno (para contar empresas por rama). */
const datosArbol = (lang: Lang) =>
  cached(`guia:arbol-datos:${lang}`, ARBOL_TTL, async () => {
    const rubros = await sequelize.query<RubroRow>(
      `SELECT ID, CODIGO, ${RUBRO_COL[lang]} AS NOMBRE FROM RUBROS_NUEVO WHERE SALE_EN_GUIA = 1 ORDER BY CODIGO`,
      { type: QueryTypes.SELECT }
    );
    const { revista, guia } = await obtenerConfig();
    const pares = await sequelize.query<{ RUBRO: number; CLIENTE: number }>(
      `SELECT DISTINCT C.RUBRO, C.CLIENTE
       FROM CLIRUB C
       JOIN RUBROS_NUEVO R ON R.ID = C.RUBRO AND R.SALE_EN_GUIA = 1
       JOIN USUARIOS U ON U.ID = C.CLIENTE
       WHERE ${ACTIVA_EN_GUIA(revista ?? 0, guia ?? 0)}`,
      { type: QueryTypes.SELECT }
    );
    return { rubros, pares };
  });

/** Familias y subcategorías (niveles 1 y 2), con la cantidad de empresas activas en cada una. */
export const listarArbol = (lang: Lang): Promise<RubroArbol[]> =>
  cached(`guia:arbol:${lang}`, ARBOL_TTL, async () => {
    const { rubros, pares } = await datosArbol(lang);
    const codigoPorId = new Map(rubros.map((r) => [r.ID, r.CODIGO]));

    const contarBajo = (prefijo: string): number => {
      const clientes = new Set<number>();
      for (const p of pares) {
        const codigo = codigoPorId.get(p.RUBRO);
        if (codigo && codigo.startsWith(prefijo)) clientes.add(p.CLIENTE);
      }
      return clientes.size;
    };

    const familias: RubroArbol[] = [];
    let actual: RubroArbol | null = null;
    for (const r of rubros) {
      const nivel = nivelDe(r.CODIGO);
      if (nivel === 1) {
        actual = { id: r.ID, codigo: r.CODIGO, nombre: r.NOMBRE, empresas: 0, subcategorias: [] };
        familias.push(actual);
      } else if (nivel === 2 && actual) {
        actual.subcategorias!.push({
          id: r.ID,
          codigo: r.CODIGO,
          nombre: r.NOMBRE,
          empresas: contarBajo(prefijoPropio(r.CODIGO, 2)),
        });
      }
      // nivel 3 (productos puntuales) no se muestra en el árbol
    }
    for (const f of familias) f.empresas = contarBajo(prefijoPropio(f.codigo, 1));
    return familias.filter((f) => (f.subcategorias?.length ?? 0) > 0);
  });

/** Se llama después de que un anunciante cambia en qué rubros está anotado (panel, "Mis rubros" ->
 *  CLIRUB): el árbol y sus conteos de empresas por categoría quedan desactualizados hasta el próximo TTL
 *  (15 min) si no se invalida a mano. Las páginas de resultados por categoría (resolverCategoria,
 *  resultadosCategoria, buscarEmpresas) no están cacheadas, así que ya reflejan el cambio al instante —
 *  no hace falta invalidar nada para esas. */
export const invalidarArbolGuia = (): void => {
  for (const lang of ['es', 'en', 'br'] as const) {
    invalidar(`guia:arbol:${lang}`);
    invalidar(`guia:arbol-datos:${lang}`);
  }
};

/** Familia o subcategoría por ID, con su padre resuelto (para el "volver"). Null si no existe o es nivel 3. */
export const resolverCategoria = async (id: number, lang: Lang): Promise<CategoriaGuia | null> => {
  const [row] = await sequelize.query<RubroRow>(
    `SELECT ID, CODIGO, ${RUBRO_COL[lang]} AS NOMBRE FROM RUBROS_NUEVO WHERE ID = :id AND SALE_EN_GUIA = 1 LIMIT 1`,
    { replacements: { id }, type: QueryTypes.SELECT }
  );
  if (!row) return null;
  const nivel = nivelDe(row.CODIGO);
  if (nivel === 3) return null; // los productos puntuales no tienen página propia, solo son un filtro

  let padre: { id: number; nombre: string } | null = null;
  if (nivel === 2) {
    const codigoFamilia = `${row.CODIGO.slice(0, 3)}000`;
    const [f] = await sequelize.query<RubroRow>(
      `SELECT ID, CODIGO, ${RUBRO_COL[lang]} AS NOMBRE FROM RUBROS_NUEVO WHERE CODIGO = :codigo LIMIT 1`,
      { replacements: { codigo: codigoFamilia }, type: QueryTypes.SELECT }
    );
    if (f) padre = { id: f.ID, nombre: f.NOMBRE };
  }
  return { id: row.ID, codigo: row.CODIGO, nombre: row.NOMBRE, nivel, padre };
};

// ------------------------------------------------------------------ resultados de una categoría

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

/** Si la empresa no tiene ficha propia (SINDINAMICA=1), search.cgi mandaba directo a su sitio. */
const externoDe = (u: Pick<UsuarioRow, 'SINDINAMICA' | 'SITE'>): string | null =>
  Number(u.SINDINAMICA) === 1 ? urlHttp(u.SITE) : null;

interface FotoRow {
  CLIENTE: number;
  ARCHIVO: string | null;
  RUBRO: number;
  D: string | null;
  D_ES: string | null;
}

interface Opciones {
  productoId?: number;
  pais?: string;
  page: number;
  limit: number;
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, '\\$&');

export const listarResultados = async (id: number, lang: Lang, op: Opciones): Promise<ResultadosGuia | null> => {
  const categoria = await resolverCategoria(id, lang);
  if (!categoria) return null;

  const prefijo = prefijoPropio(categoria.codigo, categoria.nivel);
  const descendientes = await sequelize.query<RubroRow>(
    `SELECT ID, CODIGO, ${RUBRO_COL[lang]} AS NOMBRE FROM RUBROS_NUEVO WHERE CODIGO LIKE :prefijo`,
    { replacements: { prefijo: `${escapeLike(prefijo)}%` }, type: QueryTypes.SELECT }
  );
  const idsRama = descendientes.map((d) => d.ID);
  if (idsRama.length === 0) {
    return { categoria, productoActivo: null, productos: [], paises: [], empresas: [], pagination: { page: 1, limit: op.limit, total: 0, totalPages: 0 } };
  }

  const { revista, guia } = await obtenerConfig();
  const activa = ACTIVA_EN_GUIA(revista ?? 0, guia ?? 0);

  // Filtro "producto puntual": solo se acepta si es uno de los rubros de nivel 3 que cuelgan de esta categoría
  const leafsPorId = new Map(descendientes.filter((d) => nivelDe(d.CODIGO) === 3).map((d) => [d.ID, d]));
  const productoActivo = op.productoId && leafsPorId.has(op.productoId) ? leafsPorId.get(op.productoId)! : null;
  const idsFiltro = productoActivo ? [productoActivo.ID] : idsRama;

  // Empresas anotadas en alguno de esos rubros (CLIRUB), activas en la guía
  const clientesSub = `SELECT DISTINCT C.CLIENTE FROM CLIRUB C WHERE C.RUBRO IN (:idsFiltro)`;
  const pais = op.pais ? limpio(op.pais).slice(0, 60) : '';
  const filtroPais = pais ? ' AND U.PAIS = :pais' : '';
  const replacementsBase = { idsFiltro, guia: guia ?? 0, pais };

  const [{ total }] = await sequelize.query<{ total: number }>(
    `SELECT COUNT(*) AS total FROM USUARIOS U WHERE U.ID IN (${clientesSub}) AND ${activa}${filtroPais}`,
    { replacements: replacementsBase, type: QueryTypes.SELECT }
  );

  const nombreBusqueda = productoActivo?.NOMBRE || categoria.nombre;
  const offset = (op.page - 1) * op.limit;
  const usuarios = await sequelize.query<UsuarioRow>(
    `SELECT U.ID, U.EMPRESA, U.PAIS, U.NOPUBLICARUBRO, U.SINDINAMICA, U.SITE, ${DESC_COL[lang]} AS D, DESCRIPT AS D_ES,
            MATCH (U.BUSCADOR) AGAINST (:q) AS puntuacion
     FROM USUARIOS U
     WHERE U.ID IN (${clientesSub}) AND ${activa}${filtroPais}
     ORDER BY puntuacion DESC, U.EMPRESA ASC
     LIMIT :limit OFFSET :offset`,
    { replacements: { ...replacementsBase, q: nombreBusqueda, limit: op.limit, offset }, type: QueryTypes.SELECT }
  );

  const paises = await sequelize.query<{ PAIS: string | null; cantidad: number }>(
    `SELECT U.PAIS, COUNT(*) AS cantidad FROM USUARIOS U
     WHERE U.ID IN (${clientesSub}) AND ${activa}
     GROUP BY U.PAIS ORDER BY cantidad DESC`,
    { replacements: replacementsBase, type: QueryTypes.SELECT }
  );

  const productos: FiltroProducto[] = [];
  if (leafsPorId.size > 0) {
    const conteos = await sequelize.query<{ RUBRO: number; cantidad: number }>(
      `SELECT C.RUBRO, COUNT(DISTINCT C.CLIENTE) AS cantidad
       FROM CLIRUB C JOIN USUARIOS U ON U.ID = C.CLIENTE
       WHERE C.RUBRO IN (:ids) AND ${activa}
       GROUP BY C.RUBRO`,
      { replacements: { ids: [...leafsPorId.keys()], guia: guia ?? 0 }, type: QueryTypes.SELECT }
    );
    for (const c of conteos) {
      const r = leafsPorId.get(c.RUBRO);
      if (r) productos.push({ id: r.ID, nombre: r.NOMBRE, cantidad: Number(c.cantidad) });
    }
    productos.sort((a, b) => a.nombre.localeCompare(b.nombre, lang === 'es' ? 'es' : lang));
  }

  // Una foto representativa por empresa: si hay un producto puntual elegido, de ese rubro; si no, de
  // cualquier rubro de la rama. Se ignoran fotos vencidas. Si no hay ninguna, se cae a la foto por defecto.
  const idsClientes = usuarios.map((u) => u.ID);
  const fotoPorCliente = new Map<number, FotoRow>();
  if (idsClientes.length > 0) {
    const candidatas = await sequelize.query<FotoRow>(
      `SELECT F.CLIENTE, F.ARCHIVO, F.RUBRO, F.${FOTO_DESC_COL[lang]} AS D, F.DESCRIPT AS D_ES
       FROM FOTOS F
       WHERE F.CLIENTE IN (:idsClientes) AND F.RUBRO IN (:idsFiltro) AND F.SLIDER <> 1
         AND (F.FECHAVENCE IS NULL OR F.FECHAVENCE < '1000-01-01' OR F.FECHAVENCE > NOW())
       ORDER BY F.ORDEN, F.ID`,
      { replacements: { idsClientes, idsFiltro }, type: QueryTypes.SELECT }
    );
    for (const f of candidatas) if (!fotoPorCliente.has(f.CLIENTE)) fotoPorCliente.set(f.CLIENTE, f);

    const faltantes = idsClientes.filter((id2) => !fotoPorCliente.has(id2));
    if (faltantes.length > 0) {
      const defecto = await sequelize.query<FotoRow>(
        `SELECT F.CLIENTE, F.ARCHIVO, F.RUBRO, F.${FOTO_DESC_COL[lang]} AS D, F.DESCRIPT AS D_ES
         FROM FOTOS F WHERE F.CLIENTE IN (:faltantes) AND F.FOTODEFECTO = 1
         ORDER BY F.ID`,
        { replacements: { faltantes }, type: QueryTypes.SELECT }
      );
      for (const f of defecto) if (!fotoPorCliente.has(f.CLIENTE)) fotoPorCliente.set(f.CLIENTE, f);
    }
  }

  const empresas: EmpresaGuia[] = usuarios.map((u) => {
    const oculto = Number(u.NOPUBLICARUBRO) === 1;
    const foto = fotoPorCliente.get(u.ID);
    const partes = oculto
      ? []
      : [categoria.nombre, productoActivo?.NOMBRE, foto ? pick(foto.D, foto.D_ES) : pick(u.D, u.D_ES)].filter(
          (p): p is string => !!p && p.trim() !== ''
        );
    return {
      id: u.ID,
      nombre: limpio(u.EMPRESA),
      pais: limpio(u.PAIS),
      logo: logoUrl(u.ID),
      imagen: !oculto && foto?.ARCHIVO ? fotoUrl(foto.ARCHIVO) : null,
      descripcion: partes.join(' · '),
      externo: externoDe(u),
    };
  });

  return {
    categoria,
    productoActivo: productoActivo ? { id: productoActivo.ID, nombre: productoActivo.NOMBRE } : null,
    productos,
    paises: paises.filter((p) => limpio(p.PAIS) !== '').map((p) => ({ pais: limpio(p.PAIS), cantidad: Number(p.cantidad) })),
    empresas,
    pagination: { page: op.page, limit: op.limit, total: Number(total), totalPages: Math.ceil(Number(total) / op.limit) },
  };
};

// ------------------------------------------------------------------ buscador de la guía

interface ResultadoBusqueda {
  empresas: EmpresaGuia[];
  paises: FiltroPais[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

/** Busca empresas activas en la guía por nombre o por las palabras clave de sus productos/rubros. */
export const buscarEmpresas = async (
  q: string,
  lang: Lang,
  op: { pais?: string; page: number; limit: number; /** Busca por contenido del texto (LIKE) en vez del índice de texto: encuentra palabras cortas ("mdf") que ese índice ignora */ like?: boolean }
): Promise<ResultadoBusqueda> => {
  const texto = limpio(q).slice(0, 80);
  if (!texto) return { empresas: [], paises: [], pagination: { page: 1, limit: op.limit, total: 0, totalPages: 0 } };

  const { revista, guia } = await obtenerConfig();
  const activa = ACTIVA_EN_GUIA(revista ?? 0, guia ?? 0);
  const palabras = texto
    .split(/\s+/)
    .filter((w) => w.length > 0)
    .slice(0, 8)
    .map((w) => `+${w.replace(/[+\-<>()~*"@]/g, '')}*`);
  const booleano = palabras.join(' ') || texto;
  const comodin = `%${escapeLike(texto)}%`;
  const pais = op.pais ? limpio(op.pais).slice(0, 60) : '';
  const filtroPais = pais ? ' AND U.PAIS = :pais' : '';
  const condicionTexto = op.like
    ? '(U.BUSCADOR LIKE :comodin OR U.EMPRESA LIKE :comodin)'
    : '(MATCH (U.BUSCADOR) AGAINST (:booleano IN BOOLEAN MODE) OR U.EMPRESA LIKE :comodin)';
  const puntuacionSql = op.like ? '0' : 'MATCH (U.BUSCADOR) AGAINST (:booleano IN BOOLEAN MODE)';
  const replacements = { booleano, comodin, guia: guia ?? 0, pais };

  const [{ total }] = await sequelize.query<{ total: number }>(
    `SELECT COUNT(*) AS total FROM USUARIOS U WHERE ${activa} AND ${condicionTexto}${filtroPais}`,
    { replacements, type: QueryTypes.SELECT }
  );

  const offset = (op.page - 1) * op.limit;
  const usuarios = await sequelize.query<UsuarioRow>(
    `SELECT U.ID, U.EMPRESA, U.PAIS, U.NOPUBLICARUBRO, U.SINDINAMICA, U.SITE, ${DESC_COL[lang]} AS D, DESCRIPT AS D_ES,
            ${puntuacionSql} AS puntuacion
     FROM USUARIOS U WHERE ${activa} AND ${condicionTexto}${filtroPais}
     ORDER BY puntuacion DESC, U.EMPRESA ASC LIMIT :limit OFFSET :offset`,
    { replacements: { ...replacements, limit: op.limit, offset }, type: QueryTypes.SELECT }
  );

  const paises = await sequelize.query<{ PAIS: string | null; cantidad: number }>(
    `SELECT U.PAIS, COUNT(*) AS cantidad FROM USUARIOS U WHERE ${activa} AND ${condicionTexto}
     GROUP BY U.PAIS ORDER BY cantidad DESC`,
    { replacements, type: QueryTypes.SELECT }
  );

  const idsClientes = usuarios.map((u) => u.ID);
  const fotoPorCliente = new Map<number, FotoRow>();
  if (idsClientes.length > 0) {
    const defecto = await sequelize.query<FotoRow>(
      `SELECT F.CLIENTE, F.ARCHIVO, F.RUBRO, F.${FOTO_DESC_COL[lang]} AS D, F.DESCRIPT AS D_ES
       FROM FOTOS F WHERE F.CLIENTE IN (:idsClientes) AND F.FOTODEFECTO = 1 ORDER BY F.ID`,
      { replacements: { idsClientes }, type: QueryTypes.SELECT }
    );
    for (const f of defecto) if (!fotoPorCliente.has(f.CLIENTE)) fotoPorCliente.set(f.CLIENTE, f);
  }

  const empresas: EmpresaGuia[] = usuarios.map((u) => {
    const oculto = Number(u.NOPUBLICARUBRO) === 1;
    const foto = fotoPorCliente.get(u.ID);
    return {
      id: u.ID,
      nombre: limpio(u.EMPRESA),
      pais: limpio(u.PAIS),
      logo: logoUrl(u.ID),
      imagen: !oculto && foto?.ARCHIVO ? fotoUrl(foto.ARCHIVO) : null,
      descripcion: oculto ? '' : pick(u.D, u.D_ES),
      externo: externoDe(u),
    };
  });

  return {
    empresas,
    paises: paises.filter((p) => limpio(p.PAIS) !== '').map((p) => ({ pais: limpio(p.PAIS), cantidad: Number(p.cantidad) })),
    pagination: { page: op.page, limit: op.limit, total: Number(total), totalPages: Math.ceil(Number(total) / op.limit) },
  };
};

// ------------------------------------------------------------------ categorías (para el buscador global)

/** Familias y subcategorías cuyo nombre matchea el texto (usado por el buscador general del sitio). */
export const buscarCategorias = async (q: string, lang: Lang, limit = 6): Promise<{ id: number; nombre: string }[]> => {
  const texto = limpio(q).slice(0, 80);
  if (!texto) return [];
  const rows = await sequelize.query<RubroRow>(
    `SELECT ID, CODIGO, ${RUBRO_COL[lang]} AS NOMBRE FROM RUBROS_NUEVO
     WHERE SALE_EN_GUIA = 1 AND CODIGO IS NOT NULL AND CODIGO <> '' AND ${RUBRO_COL[lang]} LIKE :comodin
     ORDER BY LENGTH(${RUBRO_COL[lang]}) ASC LIMIT :limit`,
    { replacements: { comodin: `%${escapeLike(texto)}%`, limit }, type: QueryTypes.SELECT }
  );
  return rows.filter((r) => nivelDe(r.CODIGO) !== 3).map((r) => ({ id: r.ID, nombre: r.NOMBRE }));
};
