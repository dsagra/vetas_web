import { Request, Response } from 'express';
import { successResponse, errorResponse } from '../utils/response.utils';
import {
  listarVideosAnunciante,
  crearVideo,
  actualizarVideo,
  eliminarVideo,
  ValidacionVideo,
  LimiteVideosAlcanzado,
  VideoNoEncontrado,
} from '../services/anunciante-videos.service';

const manejarError = (res: Response, error: unknown, defecto: string) => {
  if (error instanceof ValidacionVideo || error instanceof LimiteVideosAlcanzado) return res.status(400).json(errorResponse(error.message));
  if (error instanceof VideoNoEncontrado) return res.status(404).json(errorResponse('No existe ese video'));
  console.error(defecto, error);
  res.status(500).json(errorResponse(defecto));
};

/** Body JSON plano (sin archivos): a diferencia de productos/noticias, un video es solo texto. */
const datosDeBody = (req: Request) => ({
  video: typeof req.body?.video === 'string' ? req.body.video : undefined,
  titulo: typeof req.body?.titulo === 'string' ? req.body.titulo : undefined,
  tituloEn: typeof req.body?.tituloEn === 'string' ? req.body.tituloEn : undefined,
  tituloBr: typeof req.body?.tituloBr === 'string' ? req.body.tituloBr : undefined,
  portada: typeof req.body?.portada === 'boolean' ? req.body.portada : undefined,
});

/** GET /api/anunciantes/videos */
export const videos = async (req: Request, res: Response) => {
  try {
    res.json(successResponse(await listarVideosAnunciante(req.anunciante!.id)));
  } catch (error) {
    manejarError(res, error, 'No se pudieron obtener tus videos');
  }
};

/** POST /api/anunciantes/videos { video, titulo?, tituloEn?, tituloBr?, portada? } */
export const crear = async (req: Request, res: Response) => {
  try {
    const video = await crearVideo(req.anunciante!.id, datosDeBody(req));
    res.status(201).json(successResponse(video, 'Video agregado'));
  } catch (error) {
    manejarError(res, error, 'No se pudo agregar el video');
  }
};

/** POST /api/anunciantes/videos/:id — todo opcional, solo se cambia lo que venga. */
export const actualizar = async (req: Request, res: Response) => {
  const videoId = parseInt(req.params.id, 10);
  if (!Number.isInteger(videoId)) return res.status(400).json(errorResponse('Id de video inválido'));
  try {
    await actualizarVideo(req.anunciante!.id, videoId, datosDeBody(req));
    res.json(successResponse(null, 'Video actualizado'));
  } catch (error) {
    manejarError(res, error, 'No se pudo actualizar el video');
  }
};

/** POST /api/anunciantes/videos/:id/eliminar (no DELETE: la regla vieja de Apache que bloquea PUT/DELETE
 *  en todo el sitio, ver la nota en anunciantes.routes.ts). */
export const eliminar = async (req: Request, res: Response) => {
  const videoId = parseInt(req.params.id, 10);
  if (!Number.isInteger(videoId)) return res.status(400).json(errorResponse('Id de video inválido'));
  try {
    await eliminarVideo(req.anunciante!.id, videoId);
    res.json(successResponse(null, 'Video eliminado'));
  } catch (error) {
    manejarError(res, error, 'No se pudo eliminar el video');
  }
};
