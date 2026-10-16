/**
 * Página de inicio (antes index.cgi). Junta: revista y guía destacadas, productos destacados
 * (antes ProductosDestacados.pm), noticias, ferias próximas, videos aleatorios y los avisos
 * (fotos de cliente al azar) de ORDEN+FOTOS. El motor de banners vive aparte, en banners.service.ts.
 *
 * Cada sección se resuelve por separado y en paralelo: si una falla, el resto de la home se sigue
 * mostrando (mismo criterio que el resto del sitio migrado este año).
 */
import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import config from '../config/config';
import { cached } from '../utils/cache';
import { obtenerConfig } from './config.service';
import { listarNoticias } from './noticias.service';
import { listarFerias } from './ferias.service';
import { urlImagen } from './revistas.service';
import { AvisoAleatorio, HomeData, Lang, ProductoDestacado, RevistaDestacada, VideoDestacado } from '../types/home.types';

const HOME_TTL = 5 * 60_000;
// Videos y avisos son "al azar" a propósito (ORDER BY RAND()): cachearlos un rato corto no cambia esa
// sensación para quien visita (siguen rotando cada un minuto) pero evita que cada visita concurrente
// dispare su propia consulta — mismo motivo por el que productosDestacados ya estaba cacheado.
const ALEATORIOS_TTL = 60_000;

const limpio = (v: unknown): string => String(v ?? '').trim();
const mediaClientes = () => config.media.baseUrl;
const logoUrl = (id: number) => `${mediaClientes()}/clientes/logos/${id}.jpg`;
const fotoClienteUrl = (archivo: string) => `${mediaClientes()}/clientes/fotos/${archivo}`;

// Misma condición que se usa en toda la home (banners, productos, videos): activa por revista, por la
// edición vigente de la guía, o por el flag ACTIVO. A diferencia de ProductosDestacados.pm original, acá
// tanto ACTIVO_REVISTA como ACTIVO_GUIA se comparan contra la edición VIGENTE (no "distinto de cero"):
// mismo criterio ya aplicado en guía y en el buscador.
const ACTIVA = (revista: number, guia: number) => `(U.ACTIVO_REVISTA = ${revista} OR U.ACTIVO_GUIA = ${guia} OR U.ACTIVO = 1)`;

// ------------------------------------------------------------------ revista / guía destacada

interface ConfigRow {
  PAGINAS: number | null;
  MES_L: string | null;
  MES: string | null;
}
interface TituloRow {
  PAGINA: number;
  TITULO_L: string | null;
  TITULO: string | null;
}

/**
 * Datos livianos de una edición para la tarjeta destacada de la home (mes + portada + índice de
 * títulos). A diferencia de revistas.service.obtenerRevista, no lee el HTML de cada página del disco:
 * esa función es para el lector completo, acá alcanza con REVISTAS_CONFIG y REVISTAS.
 */
const tarjetaRevista = (id: number, lang: Lang): Promise<RevistaDestacada | null> => {
  if (!id || id <= 0) return Promise.resolve(null);
  return cached(`home:tarjeta:${id}:${lang}`, HOME_TTL, async () => {
    const mesCol = { es: 'MES', en: 'MES_EN', br: 'MES_BR' }[lang];
    const [cfg] = await sequelize.query<ConfigRow>(
      `SELECT PAGINAS, ${mesCol} AS MES_L, MES FROM REVISTAS_CONFIG WHERE REVISTA = :id LIMIT 1`,
      { replacements: { id }, type: QueryTypes.SELECT }
    );
    if (!cfg || !cfg.PAGINAS || cfg.PAGINAS <= 0) return null;

    const tituloCol = { es: 'SP', en: 'EN', br: 'BR' }[lang];
    const titulos = await sequelize.query<TituloRow>(
      `SELECT PAGINA, ${tituloCol} AS TITULO_L, SP AS TITULO FROM REVISTAS WHERE REVISTA = :id ORDER BY PAGINA`,
      { replacements: { id }, type: QueryTypes.SELECT }
    );
    return {
      id,
      mes: limpio(cfg.MES_L) || limpio(cfg.MES) || null,
      portada: urlImagen(id, 1, 'medium'),
      bullets: titulos
        .map((t) => ({ pagina: Number(t.PAGINA), titulo: limpio(t.TITULO_L) || limpio(t.TITULO) }))
        .filter((t) => t.titulo !== ''),
    };
  });
};

// ------------------------------------------------------------------ productos destacados

interface FotoProductoRow {
  ID: number;
  ARCHIVO: string | null;
  DESCRIPT: string | null;
  DESCRIPT_EN: string | null;
  DESCRIPT_BR: string | null;
  EMPRESA: string | null;
  CLIENTE_ID: number;
}

const tituloProducto = (r: FotoProductoRow, lang: Lang): string => {
  const localizado = lang === 'en' ? r.DESCRIPT_EN : lang === 'br' ? r.DESCRIPT_BR : null;
  return limpio(localizado) || limpio(r.DESCRIPT);
};

const aProducto = (r: FotoProductoRow, lang: Lang, destacado: boolean): ProductoDestacado => ({
  id: r.ID,
  cliente: r.CLIENTE_ID,
  empresa: limpio(r.EMPRESA),
  titulo: tituloProducto(r, lang) || 'Producto',
  imagen: fotoClienteUrl(limpio(r.ARCHIVO) || `${r.ID}.jpg`),
  logo: logoUrl(r.CLIENTE_ID),
  destacado,
});

/**
 * Carrusel de la home: primero fotos marcadas DESTACADO=1 (una por cliente), después se completa con
 * fotos al azar de otros clientes activos hasta `limite`. El CGI viejo no limitaba el total renderizado
 * (podía mostrar cientos de tarjetas de una sola foto al azar de hasta 300); acá se corta en un número
 * razonable para no mandar cientos de imágenes en cada carga de la home.
 */
export const productosDestacados = (lang: Lang, limite = 30): Promise<ProductoDestacado[]> =>
  cached(`home:productos:${lang}:${limite}`, HOME_TTL, async () => {
    const { revista, guia } = await obtenerConfig();
    const activa = ACTIVA(revista ?? 0, guia ?? 0);
    const cols = 'F.ID, F.ARCHIVO, F.DESCRIPT, F.DESCRIPT_EN, F.DESCRIPT_BR, U.EMPRESA, U.ID as CLIENTE_ID';
    const vigente = `(F.FECHAVENCE IS NULL OR F.FECHAVENCE < '1000-01-01' OR F.FECHAVENCE > NOW())`;

    const destacadas = await sequelize.query<FotoProductoRow>(
      `SELECT ${cols} FROM FOTOS F JOIN USUARIOS U ON F.CLIENTE = U.ID
       WHERE F.DESTACADO = 1 AND ${vigente} AND ${activa} ORDER BY RAND()`,
      { type: QueryTypes.SELECT }
    );

    const vistos = new Set<number>();
    const productos: ProductoDestacado[] = [];
    for (const r of destacadas) {
      if (vistos.has(r.CLIENTE_ID)) continue;
      vistos.add(r.CLIENTE_ID);
      productos.push(aProducto(r, lang, true));
    }
    if (productos.length >= limite) return productos.slice(0, limite);

    const regulares = await sequelize.query<FotoProductoRow>(
      `SELECT ${cols} FROM FOTOS F JOIN USUARIOS U ON F.CLIENTE = U.ID
       WHERE ${vigente} AND ${activa} ORDER BY RAND() LIMIT :pool`,
      { replacements: { pool: Math.max(limite * 4, 120) }, type: QueryTypes.SELECT }
    );
    for (const r of regulares) {
      if (productos.length >= limite) break;
      if (vistos.has(r.CLIENTE_ID)) continue;
      vistos.add(r.CLIENTE_ID);
      productos.push(aProducto(r, lang, false));
    }
    return productos;
  });

// ------------------------------------------------------------------ videos aleatorios

interface VideoRow {
  ID: number;
  CLIENTE: number;
  EMPRESA: string | null;
  VIDEO: string;
  TITULO_SP: string | null;
  TITULO_EN: string | null;
  TITULO_BR: string | null;
}

/**
 * Dos videos de clientes activos, al azar. El CGI viejo pedía la columna "TITULO_ES" para español, que
 * no existe en VIDEOS (la columna real es TITULO_SP): el título en español nunca se mostraba. Corregido.
 */
export const videosAleatorios = (lang: Lang, cantidad = 2): Promise<VideoDestacado[]> =>
  cached(`home:videos:${lang}:${cantidad}`, ALEATORIOS_TTL, async () => {
    const { revista, guia } = await obtenerConfig();
    const rows = await sequelize.query<VideoRow>(
      `SELECT V.ID, V.CLIENTE, U.EMPRESA, V.VIDEO, V.TITULO_SP, V.TITULO_EN, V.TITULO_BR
       FROM VIDEOS V JOIN USUARIOS U ON U.ID = V.CLIENTE
       WHERE V.TIPO = 0 AND ${ACTIVA(revista ?? 0, guia ?? 0)}
       ORDER BY RAND() LIMIT :cantidad`,
      { replacements: { cantidad }, type: QueryTypes.SELECT }
    );
    return rows
      .map((r) => {
        const titulo = limpio(lang === 'en' ? r.TITULO_EN : lang === 'br' ? r.TITULO_BR : r.TITULO_SP) || limpio(r.TITULO_SP);
        const video = limpio(r.VIDEO);
        return video ? { id: r.ID, cliente: r.CLIENTE, empresa: limpio(r.EMPRESA), titulo, video } : null;
      })
      .filter((v): v is VideoDestacado => v !== null);
  });

// ------------------------------------------------------------------ avisos (foto de cliente al azar)

/** Un aviso al azar entre los clientes con un pedido (ORDEN) para la edición vigente, de esos formatos. */
const avisoAleatorio = (avisorevista: number, formatos: string[]): Promise<AvisoAleatorio | null> => {
  if (!avisorevista) return Promise.resolve(null);
  return cached(`home:aviso:${avisorevista}:${formatos.join(',')}`, ALEATORIOS_TTL, async () => {
    const [fila] = await sequelize.query<{ CLIENTE: number; EMPRESA: string | null; ARCHIVO: string | null }>(
      `SELECT F.CLIENTE, U.EMPRESA, F.ARCHIVO FROM ORDEN O JOIN FOTOS F ON F.CLIENTE = O.ID_CLIENTE JOIN USUARIOS U ON U.ID = O.ID_CLIENTE
       WHERE O.REVISTA = :avisorevista AND F.REVISTA = :avisorevista AND F.FORMATO IN (:formatos)
       ORDER BY RAND() LIMIT 1`,
      { replacements: { avisorevista, formatos }, type: QueryTypes.SELECT }
    );
    if (!fila || !limpio(fila.ARCHIVO)) return null;
    return { cliente: fila.CLIENTE, empresa: limpio(fila.EMPRESA), imagen: fotoClienteUrl(fila.ARCHIVO!) };
  });
};

// ------------------------------------------------------------------ orquestación

const intentar = async <T>(promesa: Promise<T>, etiqueta: string, valorVacio: T): Promise<T> => {
  try {
    return await promesa;
  } catch (error) {
    console.error(`home.service: falló "${etiqueta}", se omite esa sección:`, error);
    return valorVacio;
  }
};

export const obtenerHome = async (lang: Lang): Promise<HomeData> => {
  const { revista, guia } = await obtenerConfig();
  // Igual que index.cgi: entre la edición vigente de la revista y la de la guía, los avisos salen de la
  // que tenga el número más alto (asumiendo que es la más reciente de las dos).
  const avisorevista = Math.max(revista ?? 0, guia ?? 0) || (revista ?? guia ?? 0);

  const [revistaCard, guiaCard, productos, noticias, ferias, videos, aviso1, aviso2] = await Promise.all([
    intentar(tarjetaRevista(revista ?? 0, lang), 'revista destacada', null),
    intentar(tarjetaRevista(guia ?? 0, lang), 'guía destacada', null),
    intentar(productosDestacados(lang), 'productos destacados', []),
    intentar(listarNoticias(lang, 1, 7, true).then((r) => r.items), 'noticias', []),
    intentar(listarFerias(1, 4, '').then((r) => r.items), 'ferias', []),
    intentar(videosAleatorios(lang), 'videos', []),
    intentar(avisoAleatorio(avisorevista, ['PAGINA', 'CUARTO']), 'aviso 1', null),
    intentar(avisoAleatorio(avisorevista, ['OCTAVO', 'MEDIA']), 'aviso 2', null),
  ]);

  return {
    revista: revistaCard,
    guia: guiaCard,
    productos,
    noticias,
    ferias,
    videos,
    avisos: [aviso1, aviso2].filter((a): a is AvisoAleatorio => a !== null),
  };
};
