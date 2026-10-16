/**
 * "Mis videos" del panel de anunciantes: videos de YouTube de la ficha (tabla VIDEOS). Solo se gestiona
 * TIPO=0 (YouTube) — es el único tipo que la ficha pública lee (ver construirPerfil en
 * empresas.service.ts), TIPO≠0 queda fuera del alcance de este panel.
 *
 * PORTADA es excluyente: como mucho un video por cliente puede tener PORTADA=1 (ese es el que
 * construirPerfil usa como video de portada de la ficha, en vez del slider de fotos). Si el anunciante
 * marca un video nuevo como portada, se le saca la marca al que la tuviera antes — no hace falta que el
 * anunciante la desmarque a mano primero, un cover nuevo simplemente reemplaza al viejo.
 */
import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import { idYoutube, invalidarPerfilCache } from './empresas.service';

/** Tope por cliente: sin razón de disco (no hay archivo que guardar, es solo texto), pero sigue el mismo
 *  criterio del resto del panel de no dejar una lista crecer sin límite. */
export const LIMITE_VIDEOS = 20;

const limpio = (v: unknown): string => String(v ?? '').trim();

export interface VideoAnunciante {
  id: number;
  /** ID de YouTube (lo que va después de "v=" en la URL), nunca la URL completa. */
  video: string;
  titulo: string;
  tituloEn: string;
  tituloBr: string;
  portada: boolean;
}

interface FilaVideo {
  ID: number;
  VIDEO: string | null;
  TITULO_SP: string | null;
  TITULO_EN: string | null;
  TITULO_BR: string | null;
  PORTADA: number | null;
}

const aVideo = (f: FilaVideo): VideoAnunciante => ({
  id: f.ID,
  video: limpio(f.VIDEO),
  titulo: limpio(f.TITULO_SP),
  tituloEn: limpio(f.TITULO_EN),
  tituloBr: limpio(f.TITULO_BR),
  portada: Number(f.PORTADA) === 1,
});

/** Los videos del cliente autenticado, la portada primero (mismo orden que usa la ficha pública). */
export const listarVideosAnunciante = async (clienteId: number): Promise<VideoAnunciante[]> => {
  const filas = await sequelize.query<FilaVideo>(
    `SELECT ID, VIDEO, TITULO_SP, TITULO_EN, TITULO_BR, PORTADA
     FROM VIDEOS WHERE CLIENTE = :clienteId AND TIPO = 0 ORDER BY PORTADA DESC, ID`,
    { replacements: { clienteId }, type: QueryTypes.SELECT }
  );
  return filas.map(aVideo);
};

const esDelCliente = async (videoId: number, clienteId: number): Promise<boolean> => {
  const [fila] = await sequelize.query<{ ID: number }>(
    'SELECT ID FROM VIDEOS WHERE ID = :videoId AND CLIENTE = :clienteId AND TIPO = 0',
    { replacements: { videoId, clienteId }, type: QueryTypes.SELECT }
  );
  return !!fila;
};

/** Le saca PORTADA=1 a cualquier otro video del cliente (para que el nuevo sea el único). `excluirId` es
 *  el propio video que se está guardando, para no pisarse a sí mismo en un update. */
const sacarPortadaDeLosDemas = async (clienteId: number, excluirId?: number): Promise<void> => {
  await sequelize.query(
    `UPDATE VIDEOS SET PORTADA = 0 WHERE CLIENTE = :clienteId AND TIPO = 0${excluirId ? ' AND ID <> :excluirId' : ''}`,
    { replacements: { clienteId, excluirId }, type: QueryTypes.UPDATE }
  );
};

export class VideoNoEncontrado extends Error {}
export class ValidacionVideo extends Error {}
export class LimiteVideosAlcanzado extends Error {}

interface DatosVideo {
  video?: string;
  titulo?: string;
  tituloEn?: string;
  tituloBr?: string;
  portada?: boolean;
}

/** Crea un video nuevo. `datos.video` puede ser una URL completa de YouTube o solo el ID: se normaliza acá
 *  (nunca se guarda una URL completa en la base). */
export const crearVideo = async (clienteId: number, datos: DatosVideo): Promise<VideoAnunciante> => {
  const video = idYoutube(datos.video);
  if (!video) throw new ValidacionVideo('No pudimos reconocer ese link de YouTube');

  const [{ total }] = await sequelize.query<{ total: number }>(
    'SELECT COUNT(*) as total FROM VIDEOS WHERE CLIENTE = :clienteId AND TIPO = 0',
    { replacements: { clienteId }, type: QueryTypes.SELECT }
  );
  if (Number(total) >= LIMITE_VIDEOS) throw new LimiteVideosAlcanzado(`Llegaste al máximo de ${LIMITE_VIDEOS} videos`);

  const titulo = limpio(datos.titulo).slice(0, 300);
  const tituloEn = limpio(datos.tituloEn).slice(0, 300);
  const tituloBr = limpio(datos.tituloBr).slice(0, 300);
  const portada = !!datos.portada;

  if (portada) await sacarPortadaDeLosDemas(clienteId);

  const [id] = (await sequelize.query(
    `INSERT INTO VIDEOS (CLIENTE, VIDEO, TIPO, TITULO_SP, TITULO_EN, TITULO_BR, PORTADA)
     VALUES (:clienteId, :video, 0, :titulo, :tituloEn, :tituloBr, :portada)`,
    { replacements: { clienteId, video, titulo, tituloEn, tituloBr, portada: portada ? 1 : 0 }, type: QueryTypes.INSERT }
  )) as [number, number];

  invalidarPerfilCache(clienteId);
  return { id, video, titulo, tituloEn, tituloBr, portada };
};

/** Edita un video existente. Todo es opcional: solo se cambia lo que venga. */
export const actualizarVideo = async (clienteId: number, videoId: number, datos: DatosVideo): Promise<void> => {
  if (!(await esDelCliente(videoId, clienteId))) throw new VideoNoEncontrado();

  const campos: Record<string, unknown> = {};
  const set: string[] = [];

  if (datos.video !== undefined) {
    const video = idYoutube(datos.video);
    if (!video) throw new ValidacionVideo('No pudimos reconocer ese link de YouTube');
    set.push('VIDEO = :video');
    campos.video = video;
  }
  if (datos.titulo !== undefined) {
    set.push('TITULO_SP = :titulo');
    campos.titulo = limpio(datos.titulo).slice(0, 300);
  }
  if (datos.tituloEn !== undefined) {
    set.push('TITULO_EN = :tituloEn');
    campos.tituloEn = limpio(datos.tituloEn).slice(0, 300);
  }
  if (datos.tituloBr !== undefined) {
    set.push('TITULO_BR = :tituloBr');
    campos.tituloBr = limpio(datos.tituloBr).slice(0, 300);
  }
  if (datos.portada !== undefined) {
    if (datos.portada) await sacarPortadaDeLosDemas(clienteId, videoId);
    set.push('PORTADA = :portada');
    campos.portada = datos.portada ? 1 : 0;
  }

  if (set.length > 0) {
    await sequelize.query(`UPDATE VIDEOS SET ${set.join(', ')} WHERE ID = :videoId AND CLIENTE = :clienteId`, {
      replacements: { ...campos, videoId, clienteId },
      type: QueryTypes.UPDATE,
    });
  }
  invalidarPerfilCache(clienteId);
};

export const eliminarVideo = async (clienteId: number, videoId: number): Promise<void> => {
  if (!(await esDelCliente(videoId, clienteId))) throw new VideoNoEncontrado();
  await sequelize.query('DELETE FROM VIDEOS WHERE ID = :videoId AND CLIENTE = :clienteId', {
    replacements: { videoId, clienteId },
    type: QueryTypes.DELETE,
  });
  invalidarPerfilCache(clienteId);
};
