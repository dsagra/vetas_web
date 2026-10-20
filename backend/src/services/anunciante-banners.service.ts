/**
 * "Mis banners" del panel de anunciantes: ver los banners propios con sus estadísticas, borrarlos y subir uno
 * nuevo. Borrar es una baja lógica (BANNERS.ACTIVO = 0): el banner deja de mostrarse pero la fila queda, así no
 * se pierde el historial de impresiones y clics (ANALYTICS_BANNER_* apuntan a BANNERS.ID).
 *
 * El motor de rotación (banners.service.ts) lee los banners de un caché en memoria que se refresca cada
 * minuto: un banner subido o borrado acá aparece o desaparece del sitio en hasta ~1 minuto.
 */
import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import { guardarBanner, BannerMedidaIncorrecta } from '../utils/mediaFs';
import { urlBanner } from './banners.service';

export class ValidacionBanner extends Error {}
export class LimiteBannersAlcanzado extends Error {
  constructor(max: number) {
    super(`Ya tenés ${max} banners activos. Borrá alguno para poder subir otro.`);
  }
}
export class BannerNoEncontrado extends Error {}

export type PosicionBannerAnunciante = 'hero' | 'cuerpo';

/** Anchos con los que el sitio busca cada posición (ver CONFIG_ID/anchoOk en banners.service.ts y HomeView). */
const ANCHO: Record<PosicionBannerAnunciante, number> = { hero: 1200, cuerpo: 348 };
const ALTO: Record<PosicionBannerAnunciante, number> = { hero: 200, cuerpo: 200 };
const IDIOMAS = ['ES', 'EN', 'BR'] as const;
const MAX_ACTIVOS = 6;

const limpio = (v: unknown): string => String(v ?? '').trim();

interface FilaBanner {
  ID: number;
  ARCHIVO: string;
  ENLACE: string | null;
  ANCHO: number;
  ALTO: number;
  IDIOMA: string;
}

export interface BannerAnunciante {
  id: number;
  url: string;
  enlace: string | null;
  ancho: number;
  alto: number;
  posicion: PosicionBannerAnunciante;
  idioma: string;
  impresiones: number;
  clics: number;
  impresiones30: number;
  clics30: number;
}

export const listarBannersAnunciante = async (clienteId: number): Promise<BannerAnunciante[]> => {
  const filas = await sequelize.query<FilaBanner>(
    'SELECT ID, ARCHIVO, ENLACE, ANCHO, ALTO, IDIOMA FROM BANNERS WHERE CLIENTE = :clienteId AND ACTIVO = 1 ORDER BY ID DESC',
    { replacements: { clienteId }, type: QueryTypes.SELECT }
  );
  if (filas.length === 0) return [];
  const ids = filas.map((f) => f.ID);

  const [imp, clic] = await Promise.all([
    sequelize.query<{ banner_id: number; total: number; ultimos: number }>(
      `SELECT banner_id, COUNT(*) AS total, SUM(timestamp >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)) AS ultimos
       FROM ANALYTICS_BANNER_IMPRESSIONS WHERE banner_id IN (:ids) GROUP BY banner_id`,
      { replacements: { ids }, type: QueryTypes.SELECT }
    ),
    sequelize.query<{ banner_id: number; total: number; ultimos: number }>(
      `SELECT banner_id, COUNT(*) AS total, SUM(timestamp >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)) AS ultimos
       FROM ANALYTICS_BANNER_CLICKS WHERE banner_id IN (:ids) GROUP BY banner_id`,
      { replacements: { ids }, type: QueryTypes.SELECT }
    ),
  ]);
  const deImp = new Map(imp.map((r) => [Number(r.banner_id), r]));
  const deClic = new Map(clic.map((r) => [Number(r.banner_id), r]));

  return filas.map((f) => ({
    id: f.ID,
    url: urlBanner(f.ARCHIVO),
    enlace: limpio(f.ENLACE) || null,
    ancho: f.ANCHO,
    alto: f.ALTO,
    posicion: f.ANCHO >= 1000 ? 'hero' : 'cuerpo',
    idioma: limpio(f.IDIOMA).toUpperCase(),
    impresiones: Number(deImp.get(f.ID)?.total ?? 0),
    clics: Number(deClic.get(f.ID)?.total ?? 0),
    impresiones30: Number(deImp.get(f.ID)?.ultimos ?? 0),
    clics30: Number(deClic.get(f.ID)?.ultimos ?? 0),
  }));
};

const enlaceValido = (raw: unknown): string | null => {
  const v = limpio(raw);
  if (!v) return null;
  if (v.length > 500) throw new ValidacionBanner('El enlace es demasiado largo');
  let url: URL;
  try {
    url = new URL(v);
  } catch {
    throw new ValidacionBanner('El enlace no es válido (tiene que empezar con http:// o https://)');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new ValidacionBanner('El enlace tiene que empezar con http:// o https://');
  return v;
};

/** Da de alta un banner nuevo y activo. Sin enlace, el clic lleva a la ficha de la empresa (ver BannerSlot). */
export const crearBannerAnunciante = async (
  clienteId: number,
  datos: { posicion?: string; idioma?: string; enlace?: string },
  imagen: Buffer
): Promise<number> => {
  const posicion = datos.posicion === 'hero' || datos.posicion === 'cuerpo' ? datos.posicion : null;
  if (!posicion) throw new ValidacionBanner('Elegí dónde se va a mostrar el banner');
  const idioma = limpio(datos.idioma).toUpperCase();
  if (!(IDIOMAS as readonly string[]).includes(idioma)) throw new ValidacionBanner('Elegí el idioma del banner');
  const enlace = enlaceValido(datos.enlace);

  const [{ activos }] = await sequelize.query<{ activos: number }>(
    'SELECT COUNT(*) AS activos FROM BANNERS WHERE CLIENTE = :clienteId AND ACTIVO = 1',
    { replacements: { clienteId }, type: QueryTypes.SELECT }
  );
  if (Number(activos) >= MAX_ACTIVOS) throw new LimiteBannersAlcanzado(MAX_ACTIVOS);

  const ancho = ANCHO[posicion];
  const alto = ALTO[posicion];
  let archivo: string;
  try {
    ({ archivo } = await guardarBanner(clienteId, imagen, ancho, alto));
  } catch (error) {
    if (error instanceof BannerMedidaIncorrecta) throw new ValidacionBanner(error.message);
    throw error;
  }

  // La rotación muestra primero al que tiene menos exposiciones: uno nuevo con 0 monopolizaría el lugar hasta
  // alcanzar a los demás. Arranca parejo con el menos expuesto de su misma medida.
  const [{ minimo }] = await sequelize.query<{ minimo: number | null }>(
    'SELECT MIN(EXPOSICIONES) AS minimo FROM BANNERS WHERE ACTIVO = 1 AND VETAS = 1 AND ANCHO = :ancho',
    { replacements: { ancho }, type: QueryTypes.SELECT }
  );

  const [id] = (await sequelize.query(
    `INSERT INTO BANNERS (CLIENTE, ARCHIVO, ENLACE, ANCHO, ALTO, IDIOMA, BANDERA, ORDEN, EXPOSICIONES, ACTIVO, VETAS)
     VALUES (:clienteId, :archivo, :enlace, :ancho, :alto, :idioma, 0, 0, :exposiciones, 1, 1)`,
    {
      replacements: { clienteId, archivo, enlace: enlace ?? '', ancho, alto, idioma, exposiciones: Number(minimo ?? 0) },
      type: QueryTypes.INSERT,
    }
  )) as unknown as [number];
  return id;
};

/** Baja lógica de un banner propio (nunca de otro cliente). */
export const eliminarBannerAnunciante = async (clienteId: number, bannerId: number): Promise<void> => {
  const [, afectadas] = (await sequelize.query('UPDATE BANNERS SET ACTIVO = 0 WHERE ID = :bannerId AND CLIENTE = :clienteId AND ACTIVO = 1', {
    replacements: { bannerId, clienteId },
    type: QueryTypes.UPDATE,
  })) as unknown as [unknown, number];
  if (!afectadas) throw new BannerNoEncontrado();
};
