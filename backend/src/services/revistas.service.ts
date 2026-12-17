import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import config from '../config/config';
import { cached, invalidar } from '../utils/cache';
import { Lang, PaginaRevista, Revista, RevistaResumen, Variante, Zona, FiltrosEdiciones, ResultadoEdicionesAnteriores } from '../types/revistas.types';

const META_TTL = 30 * 60_000;
const RATIO_DEFECTO = 2362 / 3248; // las páginas se escanean a 2362x3248
const ANCHO_BASE = 621; // las coordenadas de los mapas están en una grilla de 621 px de ancho

const ANCHOS: Record<Variante, number> = { thumb: 260, medium: 1000, large: 2000 };
const CALIDAD: Record<Variante, number> = { thumb: 68, medium: 76, large: 80 };
export const VARIANTES = Object.keys(ANCHOS) as Variante[];

// ------------------------------------------------------------------ origen de archivos

/** Lee un archivo de la revista, del disco (REVISTAS_DIR) o por HTTP desde el sitio actual. */
const leerArchivo = async (id: number, nombre: string): Promise<Buffer> => {
  if (!/^\d{1,3}(g\.jpg|\.htm)$/.test(nombre)) throw new Error('Archivo no permitido');
  if (config.revistas.dir) {
    return fs.promises.readFile(path.join(config.revistas.dir, String(id), nombre));
  }
  const res = await fetch(`${config.media.baseUrl}/revista/${id}/${nombre}`, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} para ${nombre}`);
  return Buffer.from(await res.arrayBuffer());
};

// ------------------------------------------------------------------ zonas clicables

const atributo = (tag: string, nombre: string): string | null => {
  const m = new RegExp(`\\b${nombre}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
  return m ? (m[1] ?? m[2] ?? m[3]) : null;
};

interface ZonaCruda {
  x: number;
  y: number;
  w: number;
  h: number;
  href: string;
}

const limitar = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Las páginas son un <img> con (a) un enlace que envuelve toda la página, (b) un <map> con <area rect>,
 * o (c) nada. Los enlaces a clientes vienen como "ID#1234".
 */
export const parsearPagina = (html: string): ZonaCruda[] => {
  const img = /<img\b[^>]*>/i.exec(html)?.[0] ?? '';
  const anchoImg = Number(atributo(img, 'width')) || ANCHO_BASE;
  const altoImg = Number(atributo(img, 'height')) || Math.round(anchoImg / RATIO_DEFECTO);
  const zonas: ZonaCruda[] = [];

  for (const m of html.matchAll(/<area\b[^>]*>/gi)) {
    const href = atributo(m[0], 'href');
    const coords = (atributo(m[0], 'coords') ?? '').split(',').map((s) => parseFloat(s));
    if (!href || coords.length < 4 || coords.some((c) => Number.isNaN(c))) continue;
    // Cualquier forma se reduce a su caja envolvente
    const xs = coords.filter((_, i) => i % 2 === 0);
    const ys = coords.filter((_, i) => i % 2 === 1);
    const [x1, x2, y1, y2] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    // Coordenadas cargadas fuera de la página (hay errores de tipeo en la carga): se descartan
    if (x1 >= anchoImg || y1 >= altoImg) continue;
    const zona = {
      x: limitar(x1 / anchoImg),
      y: limitar(y1 / altoImg),
      w: limitar(x2 / anchoImg) - limitar(x1 / anchoImg),
      h: limitar(y2 / altoImg) - limitar(y1 / altoImg),
      href,
    };
    if (zona.w > 0.005 && zona.h > 0.005) zonas.push(zona);
  }

  if (zonas.length === 0) {
    const enlace = /<a\b[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>\s*<img/i.exec(html);
    const href = enlace?.[1] ?? enlace?.[2];
    if (href) zonas.push({ x: 0, y: 0, w: 1, h: 1, href });
  }
  return zonas;
};

// ------------------------------------------------------------------ metadatos

interface ConfigRow {
  PAGINAS: number | null;
  INDICE: number | null;
  PDF: string | null;
  MES_L: string | null;
  MES: string | null;
}
interface TituloRow {
  PAGINA: number;
  TITULO_L: string | null;
  TITULO: string | null;
}

const enLote = async <T, R>(items: T[], tamano: number, fn: (x: T) => Promise<R>): Promise<R[]> => {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(tamano, items.length) }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k]);
      }
    })
  );
  return out;
};

/** Fecha del JPG original (en segundos) para versionar la URL: al reemplazar el JPG cambia la URL y se saltea la caché del navegador. */
const versionOriginal = (id: number, n: number): string => {
  if (!config.revistas.dir) return '';
  try {
    return `?v=${Math.floor(fs.statSync(path.join(config.revistas.dir, String(id), `${n}g.jpg`)).mtimeMs / 1000)}`;
  } catch {
    return '';
  }
};

export const urlImagen = (id: number, n: number, v: Variante) => `/api/revistas/${id}/paginas/${n}/${v}.webp${versionOriginal(id, n)}`;

const enlaceCliente = (idCliente: number, nombre: string, lang: Lang) =>
  `${config.media.baseUrl}/empresa.cgi?c=REVISTA_CLICKS&i=${lang}&utm_source=web&utm_medium=revista&utm_campaign=${encodeURIComponent(nombre)}&cliente=${idCliente}`;

export const obtenerRevista = async (id: number, lang: Lang): Promise<Revista | null> => {
  const clave = `revista:${id}:${lang}`;
  const revista = await cargarRevista(id, lang, clave);
  // Una edición todavía sin páginas cargadas no se cachea: si no, queda en 404 hasta que venza el TTL
  if (!revista) invalidar(clave);
  return revista;
};

const cargarRevista = (id: number, lang: Lang, clave: string): Promise<Revista | null> =>
  cached(clave, META_TTL, async () => {
    const mesCol = { es: 'MES', en: 'MES_EN', br: 'MES_BR' }[lang];
    const [cfg] = await sequelize.query<ConfigRow>(
      `SELECT PAGINAS, INDICE, PDF, ${mesCol} AS MES_L, MES FROM REVISTAS_CONFIG WHERE REVISTA = :id LIMIT 1`,
      { replacements: { id }, type: QueryTypes.SELECT }
    );
    const total = Number(cfg?.PAGINAS) || 0;
    if (!cfg || total <= 0 || total > 500) return null;

    const tituloCol = { es: 'SP', en: 'EN', br: 'BR' }[lang];
    const titulos = await sequelize.query<TituloRow>(
      `SELECT PAGINA, ${tituloCol} AS TITULO_L, SP AS TITULO FROM REVISTAS WHERE REVISTA = :id ORDER BY PAGINA`,
      { replacements: { id }, type: QueryTypes.SELECT }
    );

    // HTML de cada página -> zonas clicables (en lotes, para no saturar el disco o la red)
    const numeros = Array.from({ length: total }, (_, i) => i + 1);
    const crudas = await enLote(numeros, 6, async (n) => {
      try {
        return parsearPagina((await leerArchivo(id, `${n}.htm`)).toString('latin1'));
      } catch {
        return [] as ZonaCruda[];
      }
    });

    // Nombres de las empresas referenciadas ("ID#123")
    const idsClientes = new Set<number>();
    const conCliente = crudas.map((zs) =>
      zs.map((z) => {
        const m = /^ID#(\d+)$/.exec(z.href.trim());
        if (m) idsClientes.add(Number(m[1]));
        return { ...z, idCliente: m ? Number(m[1]) : null };
      })
    );
    const nombres = new Map<number, string>();
    if (idsClientes.size > 0) {
      const rows = await sequelize.query<{ ID: number; EMPRESA: string | null }>(
        'SELECT ID, EMPRESA FROM USUARIOS WHERE ID IN (:ids)',
        { replacements: { ids: [...idsClientes] }, type: QueryTypes.SELECT }
      );
      rows.forEach((r) => nombres.set(r.ID, (r.EMPRESA ?? '').trim()));
    }

    const paginas: PaginaRevista[] = numeros.map((n, i) => {
      const zonas: Zona[] = [];
      for (const z of conCliente[i]) {
        if (z.idCliente !== null) {
          const nombre = nombres.get(z.idCliente) ?? '';
          zonas.push({ x: z.x, y: z.y, w: z.w, h: z.h, href: enlaceCliente(z.idCliente, nombre, lang), cliente: { id: z.idCliente, nombre } });
        } else if (/^https?:\/\//i.test(z.href.trim())) {
          zonas.push({ x: z.x, y: z.y, w: z.w, h: z.h, href: z.href.trim(), cliente: null });
        }
      }
      return {
        n,
        imagenes: { thumb: urlImagen(id, n, 'thumb'), medium: urlImagen(id, n, 'medium'), large: urlImagen(id, n, 'large') },
        zonas,
      };
    });

    const pdf = (cfg.PDF ?? '').trim();
    const revista: Revista = {
      id,
      mes: (cfg.MES_L || cfg.MES || '').trim() || null,
      total,
      indice: cfg.INDICE && cfg.INDICE > 0 && cfg.INDICE <= total ? Number(cfg.INDICE) : null,
      pdf: pdf ? (/^https?:\/\//i.test(pdf) ? pdf : `${config.media.baseUrl}/${pdf.replace(/^\/+/, '')}`) : null,
      ratio: RATIO_DEFECTO,
      contenido: titulos
        .map((t) => ({ pagina: Number(t.PAGINA), titulo: (t.TITULO_L || t.TITULO || '').trim() }))
        .filter((t) => t.titulo !== '' && t.pagina >= 1 && t.pagina <= total),
      paginas,
    };
    precalentar(id, total);
    return revista;
  });

/** Todas las ediciones cargadas (con páginas), de la más nueva a la más vieja. */
export const listarRevistas = (lang: Lang): Promise<RevistaResumen[]> =>
  cached(`revistas:lista:${lang}`, META_TTL, async () => {
    const mesCol = { es: 'MES', en: 'MES_EN', br: 'MES_BR' }[lang];
    const rows = await sequelize.query<{ REVISTA: number; PAGINAS: number; MES_L: string | null; MES: string | null }>(
      `SELECT REVISTA, PAGINAS, ${mesCol} AS MES_L, MES FROM REVISTAS_CONFIG WHERE PAGINAS > 0 ORDER BY REVISTA DESC, ID DESC`,
      { type: QueryTypes.SELECT }
    );
    const vistas = new Set<number>();
    const out: RevistaResumen[] = [];
    for (const r of rows) {
      if (vistas.has(r.REVISTA)) continue; // por si una edición tiene más de una fila de configuración
      vistas.add(r.REVISTA);
      out.push({ id: Number(r.REVISTA), mes: (r.MES_L || r.MES || '').trim() || null, total: Number(r.PAGINAS) });
    }
    return out;
  });

// ------------------------------------------------------------------ ediciones anteriores

// Igual que revistasanteriores.cgi: cuando a una edición vieja le falta el mes cargado, se calcula
// asumiendo periodicidad mensual desde una edición de referencia conocida.
const REVISTA_BASE = 526;
const MES_BASE = 5; // mayo (1-indexado, como en el Perl)
const ANIO_BASE = 2026;
const MESES: Record<Lang, string[]> = {
  es: ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  br: ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'],
};
const mesTotalDe = (numeroRevista: number) => ANIO_BASE * 12 + (MES_BASE - 1) + (numeroRevista - REVISTA_BASE);
const fechaCalculada = (numeroRevista: number, lang: Lang): string => {
  const total = mesTotalDe(numeroRevista);
  return `${MESES[lang][total % 12]} ${Math.floor(total / 12)}`;
};
const anioCalculado = (numeroRevista: number): number => Math.floor(mesTotalDe(numeroRevista) / 12);

interface ConfigAnteriorRow {
  REVISTA: number;
  PAGINAS: number;
  MES_L: string | null;
  MES: string | null;
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, '\\$&');

/**
 * Todas las ediciones (con filtros de año, rango de número y búsqueda de nota) para "Ediciones
 * anteriores". El filtro por año no es una columna: se calcula igual que en el CGI viejo, así que se
 * trae todo lo que matchea el resto de los filtros y se filtra/pagina en memoria (la tabla es chica:
 * unos cientos de filas como mucho).
 */
export const listarEdicionesAnteriores = async (
  lang: Lang,
  page: number,
  limit: number,
  filtros: FiltrosEdiciones
): Promise<ResultadoEdicionesAnteriores> => {
  const mesCol = { es: 'MES', en: 'MES_EN', br: 'MES_BR' }[lang];
  const spCol = { es: 'SP', en: 'EN', br: 'BR' }[lang];

  const condiciones: string[] = [];
  const replacements: Record<string, unknown> = {};
  if (filtros.desde) {
    condiciones.push('REVISTA >= :desde');
    replacements.desde = filtros.desde;
  }
  if (filtros.hasta) {
    condiciones.push('REVISTA <= :hasta');
    replacements.hasta = filtros.hasta;
  }
  if (filtros.buscar) {
    condiciones.push(`REVISTA IN (SELECT DISTINCT REVISTA FROM REVISTAS WHERE ${spCol} LIKE :buscar)`);
    replacements.buscar = `%${escapeLike(filtros.buscar)}%`;
  }
  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';

  const rows = await sequelize.query<ConfigAnteriorRow>(
    `SELECT REVISTA, PAGINAS, ${mesCol} AS MES_L, MES FROM REVISTAS_CONFIG ${where} ORDER BY REVISTA DESC`,
    { replacements, type: QueryTypes.SELECT }
  );

  const vistas = new Set<number>();
  const todas: { id: number; mes: string | null; anio: number | null }[] = [];
  for (const r of rows) {
    if (vistas.has(r.REVISTA)) continue; // por si una edición tiene más de una fila de configuración
    vistas.add(r.REVISTA);

    let mes = (r.MES_L || r.MES || '').trim() || null;
    if (!mes && r.REVISTA >= 100) mes = fechaCalculada(r.REVISTA, lang);

    let anio: number | null = null;
    const m = /(\d{4})/.exec(mes ?? '');
    if (m) anio = Number(m[1]);
    else if (r.REVISTA >= 100) anio = anioCalculado(r.REVISTA);

    if (filtros.anio && anio !== filtros.anio) continue;
    todas.push({ id: Number(r.REVISTA), mes, anio });
  }

  const total = todas.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const paginaFinal = Math.min(Math.max(page, 1), totalPages);
  const offset = (paginaFinal - 1) * limit;
  const pagina = todas.slice(offset, offset + limit);

  const bullets = await Promise.all(
    pagina.map((r) =>
      sequelize.query<{ PAGINA: number; TITULO: string }>(
        `SELECT PAGINA, ${spCol} AS TITULO FROM REVISTAS WHERE REVISTA = :id ORDER BY PAGINA`,
        { replacements: { id: r.id }, type: QueryTypes.SELECT }
      )
    )
  );

  return {
    items: pagina.map((r, i) => ({
      id: r.id,
      mes: r.mes,
      anio: r.anio,
      portada: urlImagen(r.id, 1, 'thumb'),
      bullets: bullets[i]
        .map((b) => ({ pagina: Number(b.PAGINA), titulo: b.TITULO.trim() }))
        .filter((b) => b.titulo !== ''),
    })),
    pagination: { page: paginaFinal, limit, total, totalPages },
  };
};

// ------------------------------------------------------------------ buscador

export interface PaginaBuscada {
  revista: number;
  pagina: number;
  titulo: string;
  imagen: string;
}

export interface ResultadoBusquedaRevistas {
  items: PaginaBuscada[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

/** Páginas de revista cuyo título (en el idioma pedido) contiene alguna de las palabras buscadas. */
export const buscarRevistas = async (q: string, lang: Lang, page: number, limit: number): Promise<ResultadoBusquedaRevistas> => {
  const vacio: ResultadoBusquedaRevistas = { items: [], pagination: { page: 1, limit, total: 0, totalPages: 0 } };
  const texto = q.trim().slice(0, 80);
  if (!texto) return vacio;

  const col = { es: 'SP', en: 'EN', br: 'BR' }[lang];
  const palabras = texto.split(/\s+/).filter(Boolean).slice(0, 8);
  if (palabras.length === 0) return vacio;
  const replacements: Record<string, unknown> = {};
  const grupos = palabras.map((w, i) => {
    replacements[`w${i}`] = `%${w.replace(/[\\%_]/g, '\\$&')}%`;
    return `${col} LIKE :w${i}`;
  });
  const where = `(${grupos.join(' OR ')}) AND ${col} <> ''`;

  const offset = (page - 1) * limit;
  const [{ total }] = await sequelize.query<{ total: number }>(
    `SELECT COUNT(*) AS total FROM REVISTAS WHERE ${where}`,
    { replacements, type: QueryTypes.SELECT }
  );
  const rows = await sequelize.query<{ REVISTA: number; PAGINA: number; TITULO: string }>(
    `SELECT REVISTA, PAGINA, ${col} AS TITULO FROM REVISTAS WHERE ${where}
     ORDER BY REVISTA DESC, PAGINA ASC LIMIT :limit OFFSET :offset`,
    { replacements: { ...replacements, limit, offset }, type: QueryTypes.SELECT }
  );
  return {
    items: rows.map((r) => ({
      revista: Number(r.REVISTA),
      pagina: Number(r.PAGINA),
      titulo: r.TITULO.trim(),
      imagen: urlImagen(Number(r.REVISTA), Number(r.PAGINA), 'thumb'),
    })),
    pagination: { page, limit, total: Number(total), totalPages: Math.ceil(Number(total) / limit) },
  };
};

// ------------------------------------------------------------------ imágenes optimizadas

/** sharp se carga recién al usarlo: si falta en el servidor, la API arranca igual y solo pierde las imágenes optimizadas. */
export class SharpNoDisponible extends Error {}

type SharpFn = typeof import('sharp');
let sharpModulo: SharpFn | null | undefined;
let sharpError: string | null = null;
const cargarSharp = async (): Promise<SharpFn | null> => {
  if (sharpModulo !== undefined) return sharpModulo;
  try {
    sharpModulo = (await import('sharp')).default;
  } catch (error) {
    sharpModulo = null;
    sharpError = (error as Error).message;
    console.error('sharp no está instalado o no se pudo cargar (¿falta "Run NPM Install"?). Las imágenes de las revistas se sirven sin optimizar:', (error as Error).message);
  }
  return sharpModulo;
};

const rutaCache = (id: number, n: number, v: Variante) => path.join(config.cacheDir, 'revistas', String(id), `${n}-${v}.webp`);

let activos = 0;
const espera: (() => void)[] = [];
const conCupo = async <T>(fn: () => Promise<T>): Promise<T> => {
  if (activos >= 2) await new Promise<void>((r) => espera.push(r));
  activos++;
  try {
    return await fn();
  } finally {
    activos--;
    espera.shift()?.();
  }
};

/** Diagnóstico para /api/health/imagenes: dice si sharp carga y, si no, por qué (sin rutas del servidor). */
export const estadoImagenes = async () => {
  const sharp = await cargarSharp();
  // Datos del sistema para saber si es compatible con los binarios de sharp. Solo se leen archivos y se
  // ejecuta `ldd`: process.report.getReport() hacía abortar la app en el hosting.
  const leer = (archivo: string) => {
    try {
      return fs.readFileSync(archivo, 'utf8');
    } catch {
      return null;
    }
  };
  const sistema =
    /^PRETTY_NAME="?([^"\n]+)/m.exec(leer('/etc/os-release') ?? '')?.[1] ?? leer('/etc/redhat-release')?.trim() ?? null;
  const glibc = (() => {
    try {
      const salida = execFileSync('ldd', ['--version'], { timeout: 2000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      return salida.split('\n')[0].trim().slice(0, 120);
    } catch {
      return null;
    }
  })();
  return {
    sharp: sharp ? 'ok' : 'no-disponible',
    version: sharp ? (sharp as unknown as { versions: { sharp: string } }).versions.sharp : null,
    motivo: sharpError ? sharpError.replace(/(?:\/[^\s'":)]+){2,}/g, '<ruta>').slice(0, 500) : null,
    node: process.version,
    plataforma: `${process.platform}-${process.arch}`,
    sistema,
    glibc,
  };
};

const enCurso = new Map<string, Promise<string>>();

/** Con REVISTAS_DIR, un JPG reemplazado después de generar el WebP obliga a regenerarlo (por HTTP no hay forma barata de saberlo). */
const originalMasNuevo = (id: number, n: number, destino: string): boolean => {
  if (!config.revistas.dir) return false;
  try {
    return fs.statSync(path.join(config.revistas.dir, String(id), `${n}g.jpg`)).mtimeMs > fs.statSync(destino).mtimeMs;
  } catch {
    return false;
  }
};

/** Devuelve la ruta del WebP de la variante pedida, generándolo a partir de la imagen original si hace falta. */
export const imagenPagina = async (id: number, n: number, v: Variante): Promise<string> => {
  const destino = rutaCache(id, n, v);
  if (fs.existsSync(destino) && !originalMasNuevo(id, n, destino)) return destino;
  const clave = `${id}/${n}/${v}`;
  const previa = enCurso.get(clave);
  if (previa) return previa;

  const trabajo = conCupo(async () => {
    const sharp = await cargarSharp();
    if (!sharp) throw new SharpNoDisponible();
    const original = await leerArchivo(id, `${n}g.jpg`);
    const webp = await sharp(original, { failOn: 'none', limitInputPixels: 60_000_000 })
      .rotate() // respeta la orientación EXIF
      .resize({ width: ANCHOS[v], withoutEnlargement: true })
      .webp({ quality: CALIDAD[v] })
      .toBuffer();
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    const tmp = `${destino}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, webp);
    fs.renameSync(tmp, destino);
    return destino;
  }).finally(() => enCurso.delete(clave));
  enCurso.set(clave, trabajo);
  return trabajo;
};

const precalentadas = new Set<number>();

/** Genera en segundo plano miniaturas y versión mediana de toda la edición (una vez por reinicio). */
const precalentar = (id: number, total: number) => {
  if (precalentadas.has(id)) return;
  precalentadas.add(id);
  void (async () => {
    if (!(await cargarSharp())) return;
    for (let n = 1; n <= total; n++) {
      for (const v of ['medium', 'thumb'] as Variante[]) {
        try {
          await imagenPagina(id, n, v);
        } catch (error) {
          console.warn(`Revista ${id} p.${n} (${v}): ${(error as Error).message}`);
        }
      }
    }
    console.log(`Revista ${id}: imágenes optimizadas listas`);
  })();
};

// ------------------------------------------------------------------ estadísticas

export type FuenteVista = 'web' | 'facebook' | 'newsletter' | 'cliente';
const COLUMNA_VISTA: Record<FuenteVista, string> = { web: 'CONTADOR', facebook: 'FACEBOOK', newsletter: 'NEWS', cliente: 'NEWSCLIENTE' };

/**
 * Suma una vista a la página (columna según de dónde vino) y, si viene de un aviso de un anunciante
 * (`orden`), lo marca como visto, igual que hacía maga.cgi.
 */
export const registrarVista = async (id: number, n: number, fuente: FuenteVista, orden: number | null): Promise<boolean> => {
  const col = COLUMNA_VISTA[fuente];
  const [, filas] = await sequelize.query(
    `UPDATE REVISTAS SET ${col} = COALESCE(${col}, 0) + 1 WHERE REVISTA = :id AND PAGINA = :n`,
    { replacements: { id, n }, type: QueryTypes.UPDATE }
  );
  if (orden !== null) {
    await sequelize.query('UPDATE ORDEN SET VISTO = 1 WHERE ID_ORDEN = :orden', { replacements: { orden }, type: QueryTypes.UPDATE });
  }
  return filas > 0;
};
