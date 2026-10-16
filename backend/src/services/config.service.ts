import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import { cached } from '../utils/cache';

export interface SiteConfig {
  /** ID de la edición actual de la revista VETAS */
  revista: number | null;
  /** ID de la edición actual de la revista Mueble & Decoración */
  mueble: number | null;
  /** ID de la edición actual de la guía */
  guia: number | null;
}

const CONFIG_TTL = 5 * 60_000;

export const obtenerConfig = () =>
  cached('config:site', CONFIG_TTL, async (): Promise<SiteConfig> => {
    const [row] = await sequelize.query<{ REVISTA: number | null; MUEBLE: number | null; GUIA: number | null }>(
      'SELECT REVISTA, MUEBLE, GUIA FROM CONFIG WHERE ID = 1',
      { type: QueryTypes.SELECT }
    );
    return { revista: row?.REVISTA ?? null, mueble: row?.MUEBLE ?? null, guia: row?.GUIA ?? null };
  });
