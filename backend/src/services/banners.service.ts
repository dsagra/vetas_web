/**
 * Motor de banners de la home (antes Banners.pm / banne() y banne2()).
 *
 * Rotación: cada banner tiene su propia BANDERA (0/1) y cada posición (BANNERS_CONFIG.BANDERA) tiene
 * una bandera global. Se muestran los banners cuya BANDERA coincide con la global, del que tiene menos
 * exposiciones primero; al mostrarse, su bandera se invierte (deja de ser elegible hasta que la bandera
 * global vuelva a coincidir). Cuando ya no queda nadie elegible del lado actual, se invierte la bandera
 * global y se abre el otro grupo. Misma idea del CGI viejo, con las mismas tres correcciones de siempre
 * (condición de carrera real, EXPO que se reseteaba a 100, condición de "activa en la guía" inconsistente
 * entre banne()/banne2()) — ver historial de este archivo para el detalle de cada una.
 *
 * Segunda versión (esta): todo lo anterior estaba implementado consultando la base en cada elección
 * (SELECT + UPDATE optimista, con reintentos). En este hosting cada una de esas consultas tarda
 * segundos — medido con EXPLAIN e índice puesto, sigue sin bajar de ~1-2s por consulta individual — así
 * que elegir 10 banners para la home (1 hero + 9 de cuerpo) terminaba tardando decenas de segundos sin
 * importar cómo se agruparan o paralelizaran los pedidos: el problema no era cuántas conexiones se abrían,
 * era que cada ida y vuelta a la base es cara acá.
 *
 * La solución de fondo es sacar la elección del camino caliente de cada visita: se mantiene en memoria
 * la lista completa de banners elegibles (se refresca sola cada CACHE_TTL_MS, en background, sin que
 * ninguna visita tenga que esperarla) y elegir un banner pasa a ser un filtro+sort en un array de unos
 * cientos de elementos — microsegundos, no segundos. Los cambios de BANDERA/EXPOSICIONES que antes eran
 * un UPDATE inmediato por elección ahora se acumulan en memoria y se vuelcan a la base en batch cada
 * FLUSH_INTERVAL_MS, también en background.
 *
 * Qué se pierde: EXPOSICIONES/BANDERA en la base quedan "eventualmente consistentes" (hasta
 * FLUSH_INTERVAL_MS de atraso) en vez de exactas al segundo, y si el proceso Node se reinicia entre
 * flushes se pierden los incrementos pendientes. Ninguna de las dos cosas importa acá: EXPOSICIONES es
 * puramente el criterio interno de rotación (no es lo que ve el anunciante — eso es un contador aparte,
 * CONTA_CLIENTES/CLIENTES_CONTADOR vía registrarAccion, que sigue escribiéndose igual que antes en cada
 * elección real), y la rotación se autocorrige sola con el tiempo aunque se pierda algún incremento.
 * También significa que activar/desactivar un banner (o cambiar de edición de guía/revista) puede tardar
 * hasta CACHE_TTL_MS en reflejarse en el sitio en vez de ser instantáneo — normal y esperable para este
 * tipo de caché.
 *
 * Como todo esto corre en un solo proceso Node de un solo hilo, no hace falta ningún lock: elegirDeCache()
 * no tiene ningún await adentro, así que nunca puede quedar a mitad de camino cuando otra visita entra.
 */
import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import config from '../config/config';
import { obtenerConfig } from './config.service';
import { registrarAccion, ContextoVisita } from './empresas-conteo.service';
import { esBot } from '../utils/request';
import { BannerElegido, Lang, PosicionBanner } from '../types/banners.types';

const CONFIG_ID: Record<PosicionBanner, 1 | 2> = { hero: 2, cuerpo: 1 };

const IDIOMAS_ACEPTADOS: Record<Lang, string[]> = {
  es: ['SP', 'ES'],
  en: ['EN'],
  br: ['BR'],
};

const limpio = (v: unknown): string => String(v ?? '').trim();

// Misma condición que search.cgi/banne(): activa por la edición vigente de VETAS, por la edición vigente de
// Mueble & Decoración, por la edición vigente de la guía, o por el flag ACTIVO. (banne() original también
// aceptaba U.REVISTA igual a la edición vigente de Mueble — se preserva: es un cuarto canal de activación
// legítimo para anunciantes que solo pautan en esa revista.) ACTIVO_REVISTA se compara contra la edición
// vigente (CONFIG.REVISTA), no contra "distinto de cero" — mismo criterio que ACTIVO_GUIA.
const ACTIVA = (revista: number, guia: number, mueble: number) =>
  `(U.ACTIVO_REVISTA = ${revista} OR U.REVISTA = ${mueble} OR U.ACTIVO_GUIA = ${guia} OR U.ACTIVO = 1)`;

export const urlBanner = (archivo: string) => `${config.media.baseUrl}/banners/${archivo}`;

// ------------------------------------------------------------------ Caché en memoria

interface BannerCache {
  id: number;
  cliente: number;
  empresa: string;
  archivo: string;
  enlace: string | null;
  ancho: number;
  alto: number;
  idioma: string;
  bandera: number;
  orden: number;
  exposiciones: number;
}

interface BannerCacheRow {
  ID: number;
  CLIENTE: number;
  EMPRESA: string | null;
  ARCHIVO: string;
  ENLACE: string;
  ANCHO: number;
  ALTO: number;
  IDIOMA: string;
  BANDERA: number;
  ORDEN: number;
  EXPOSICIONES: number;
}

const CACHE_TTL_MS = 60_000;
// Configurable solo para poder probar el flush sin esperar 30s reales (ver .scratch/mockbanners_flush.js).
const FLUSH_INTERVAL_MS = Number(process.env.BANNERS_FLUSH_MS) || 30_000;

let cacheBanners: BannerCache[] | null = null;
let cacheConfig: Record<1 | 2, number> = { 1: 0, 2: 0 };
let cacheVence = 0;
let cargaEnCurso: Promise<void> | null = null;

// Ids/posiciones con cambios en memoria todavía no volcados a la base.
const idsSucios = new Set<number>();
const configSucio = new Set<1 | 2>();

const cargarCache = async (): Promise<void> => {
  const { revista, guia, mueble } = await obtenerConfig();
  const filas = await sequelize.query<BannerCacheRow>(
    `SELECT B.ID, B.CLIENTE, U.EMPRESA, B.ARCHIVO, B.ENLACE, B.ANCHO, B.ALTO, B.IDIOMA, B.BANDERA, B.ORDEN, B.EXPOSICIONES
     FROM BANNERS B JOIN USUARIOS U ON U.ID = B.CLIENTE
     WHERE B.ACTIVO = 1 AND B.VETAS = 1 AND ${ACTIVA(revista ?? 0, guia ?? 0, mueble ?? 0)}`,
    { type: QueryTypes.SELECT }
  );
  const configRows = await sequelize.query<{ ID: 1 | 2; BANDERA: number }>('SELECT ID, BANDERA FROM BANNERS_CONFIG', {
    type: QueryTypes.SELECT,
  });

  // No se pisan los cambios en memoria todavía no volcados: si un banner tiene cambios pendientes de
  // flush, se conserva su estado en memoria (más nuevo) en vez del que acaba de llegar de la base.
  const pendientes = new Map(cacheBanners?.filter((b) => idsSucios.has(b.id)).map((b) => [b.id, b]));
  cacheBanners = filas.map((f) =>
    pendientes.get(f.ID) ?? {
      id: f.ID,
      cliente: f.CLIENTE,
      empresa: limpio(f.EMPRESA),
      archivo: f.ARCHIVO,
      enlace: limpio(f.ENLACE) || null,
      ancho: f.ANCHO,
      alto: f.ALTO,
      idioma: f.IDIOMA,
      bandera: f.BANDERA,
      orden: f.ORDEN,
      exposiciones: f.EXPOSICIONES,
    }
  );
  for (const r of configRows) {
    if (!configSucio.has(r.ID)) cacheConfig[r.ID] = r.BANDERA;
  }
  cacheVence = Date.now() + CACHE_TTL_MS;
};

/** Primera vez: espera a que cargue (no hay nada que servir todavía). Después: sirve lo que haya en
 *  memoria y, si ya venció el TTL, dispara un refresh en background sin bloquear esta visita. */
const asegurarCache = async (): Promise<void> => {
  if (!cacheBanners) {
    if (!cargaEnCurso) cargaEnCurso = cargarCache().finally(() => (cargaEnCurso = null));
    await cargaEnCurso;
    return;
  }
  if (Date.now() >= cacheVence) {
    cacheVence = Date.now() + CACHE_TTL_MS; // evita que varias visitas disparen el refresh a la vez
    void cargarCache().catch((error) => console.error('No se pudo refrescar el caché de banners:', error));
  }
};

const flush = async (): Promise<void> => {
  if (!cacheBanners) return;
  const ids = [...idsSucios];
  idsSucios.clear();
  for (const id of ids) {
    const b = cacheBanners.find((x) => x.id === id);
    if (!b) continue;
    try {
      await sequelize.query('UPDATE BANNERS SET BANDERA = :bandera, EXPOSICIONES = :exp WHERE ID = :id', {
        replacements: { bandera: b.bandera, exp: b.exposiciones, id: b.id },
        type: QueryTypes.UPDATE,
      });
    } catch (error) {
      console.error(`No se pudo guardar el banner ${id} (se reintenta en el próximo flush):`, error);
      idsSucios.add(id);
    }
  }

  const cfgs = [...configSucio];
  configSucio.clear();
  for (const cfgId of cfgs) {
    try {
      await sequelize.query('UPDATE BANNERS_CONFIG SET BANDERA = :bandera WHERE ID = :id', {
        replacements: { bandera: cacheConfig[cfgId], id: cfgId },
        type: QueryTypes.UPDATE,
      });
    } catch (error) {
      console.error(`No se pudo guardar BANNERS_CONFIG ${cfgId} (se reintenta en el próximo flush):`, error);
      configSucio.add(cfgId);
    }
  }
};

// Vuelca los cambios pendientes cada FLUSH_INTERVAL_MS. unref() para que este timer no le impida
// terminar al proceso si tiene que cerrarse (deploy, reinicio).
setInterval(() => void flush(), FLUSH_INTERVAL_MS).unref();

/** Un intento de elección, sobre el caché en memoria (sin await adentro: no hace falta lock). */
const elegirDeCache = (configId: 1 | 2, ancho: number, idiomas: string[] | null): BannerElegido | null => {
  if (!cacheBanners) return null;
  const anchoOk = (b: BannerCache) => (configId === 1 ? b.ancho === ancho || b.ancho === 348 : b.ancho === ancho);
  const idiomaOk = (b: BannerCache) => !idiomas || idiomas.includes(b.idioma.toUpperCase());

  const candidatosCon = (bandera: number) =>
    cacheBanners!.filter((b) => anchoOk(b) && idiomaOk(b) && b.bandera === bandera);

  const global = cacheConfig[configId];
  let candidatos = candidatosCon(global);
  if (candidatos.length === 0) {
    // No queda nadie del lado actual: se abre el otro grupo (como hacía Banners.pm) y se reintenta.
    cacheConfig[configId] = global ? 0 : 1;
    configSucio.add(configId);
    candidatos = candidatosCon(cacheConfig[configId]);
    if (candidatos.length === 0) return null;
  }

  candidatos.sort((a, b) => a.exposiciones - b.exposiciones || a.orden - b.orden);
  const elegido = candidatos[0];

  elegido.bandera = elegido.bandera ? 0 : 1;
  elegido.exposiciones += 1;
  idsSucios.add(elegido.id);

  return {
    id: elegido.id,
    cliente: elegido.cliente,
    empresa: elegido.empresa,
    archivo: elegido.archivo,
    enlace: elegido.enlace,
    ancho: elegido.ancho,
    alto: elegido.alto,
  };
};

/** Elige el próximo banner para una posición y ancho, y registra la exposición (no bloqueante). */
export const elegirBanner = async (
  posicion: PosicionBanner,
  ancho: number,
  lang: Lang,
  ctx: ContextoVisita
): Promise<BannerElegido | null> => {
  await asegurarCache();
  const configId = CONFIG_ID[posicion];

  let elegido = elegirDeCache(configId, ancho, IDIOMAS_ACEPTADOS[lang]);
  if (!elegido) {
    // Sin banners en el idioma pedido (pasa sobre todo en portugués, con muy pocos cargados):
    // mejor mostrar cualquiera activo que dejar el espacio vacío.
    elegido = elegirDeCache(configId, ancho, null);
  }
  if (elegido && !esBot(ctx.userAgent)) {
    void registrarAccion(elegido.cliente, 'BANNERS_EXPO', ctx).catch((error) =>
      console.error(`No se pudo contar la exposición del banner ${elegido!.id}:`, error)
    );
  }
  return elegido;
};

/** Elige varios banners en una sola llamada (pensado para la home: 1 hero + 9 del cuerpo). Con el caché
 *  en memoria esto ya no pega contra la base salvo la primera vez que arranca el proceso. */
export const elegirBanners = async (
  items: { posicion: PosicionBanner; ancho: number }[],
  lang: Lang,
  ctx: ContextoVisita
): Promise<(BannerElegido | null)[]> => {
  await asegurarCache();
  return items.map(({ posicion, ancho }) => {
    const configId = CONFIG_ID[posicion];
    let elegido = elegirDeCache(configId, ancho, IDIOMAS_ACEPTADOS[lang]);
    if (!elegido) elegido = elegirDeCache(configId, ancho, null);
    if (elegido && !esBot(ctx.userAgent)) {
      void registrarAccion(elegido.cliente, 'BANNERS_EXPO', ctx).catch((error) =>
        console.error(`No se pudo contar la exposición del banner ${elegido!.id}:`, error)
      );
    }
    return elegido;
  });
};
