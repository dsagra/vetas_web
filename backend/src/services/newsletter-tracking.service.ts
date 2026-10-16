/**
 * Aperturas y clicks del newsletter. Dos endpoints públicos (sin login: los pega el propio cliente de
 * mail de quien lo recibe, nunca un pedido autenticado) — ver newsletter-tracking.routes.ts.
 */
import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import config from '../config/config';

/** GIF transparente de 1x1, el píxel de apertura más chico posible. */
export const PIXEL_GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64');

export const registrarApertura = async (campaniaId: number, suscriptorId: number): Promise<void> => {
  await sequelize.query(`INSERT INTO NEWSLETTER_EVENTOS (CAMPANIA_ID, SUSCRIPTOR_ID, TIPO) VALUES (:campaniaId, :suscriptorId, 'apertura')`, {
    replacements: { campaniaId, suscriptorId },
    type: QueryTypes.INSERT,
  });
};

export const registrarClick = async (campaniaId: number, suscriptorId: number, url: string): Promise<void> => {
  await sequelize.query(`INSERT INTO NEWSLETTER_EVENTOS (CAMPANIA_ID, SUSCRIPTOR_ID, TIPO, URL) VALUES (:campaniaId, :suscriptorId, 'click', :url)`, {
    replacements: { campaniaId, suscriptorId, url: url.slice(0, 500) },
    type: QueryTypes.INSERT,
  });
};

export interface EstadisticasCampania {
  aperturasUnicas: number;
  clicksUnicos: number;
}

export const estadisticasDeCampania = async (campaniaId: number): Promise<EstadisticasCampania> => {
  const [[{ aperturas }], [{ clicks }]] = await Promise.all([
    sequelize.query<{ aperturas: number }>(
      `SELECT COUNT(DISTINCT SUSCRIPTOR_ID) AS aperturas FROM NEWSLETTER_EVENTOS WHERE CAMPANIA_ID = :campaniaId AND TIPO = 'apertura'`,
      { replacements: { campaniaId }, type: QueryTypes.SELECT }
    ),
    sequelize.query<{ clicks: number }>(
      `SELECT COUNT(DISTINCT SUSCRIPTOR_ID) AS clicks FROM NEWSLETTER_EVENTOS WHERE CAMPANIA_ID = :campaniaId AND TIPO = 'click'`,
      { replacements: { campaniaId }, type: QueryTypes.SELECT }
    ),
  ]);
  return { aperturasUnicas: Number(aperturas), clicksUnicos: Number(clicks) };
};

/** true si la URL es del propio sitio (nunca se redirige a un dominio ajeno desde /click: si no, el
 *  endpoint sería un open redirect que cualquiera podría usar para armar un link de phishing con cara de
 *  vetas.com). Acepta tanto rutas relativas ("/noticias/1") como absolutas al propio dominio. */
export const esUrlPropia = (url: string): boolean => {
  if (url.startsWith('/') && !url.startsWith('//')) return true;
  try {
    return new URL(url).origin === new URL(config.media.baseUrl).origin;
  } catch {
    return false;
  }
};
