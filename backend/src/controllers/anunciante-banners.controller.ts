import { Request, Response } from 'express';
import { successResponse, errorResponse } from '../utils/response.utils';
import { BannersDirNoConfigurado, pareceImagen, pareceGif } from '../utils/mediaFs';
import { uploadBanner, conSubida as envolverSubida } from '../middlewares/upload';
import {
  listarBannersAnunciante,
  crearBannerAnunciante,
  eliminarBannerAnunciante,
  ValidacionBanner,
  LimiteBannersAlcanzado,
  BannerNoEncontrado,
} from '../services/anunciante-banners.service';

export const conSubidaBanner = envolverSubida(uploadBanner);

const manejarError = (res: Response, error: unknown, defecto: string) => {
  if (error instanceof ValidacionBanner || error instanceof LimiteBannersAlcanzado) return res.status(400).json(errorResponse(error.message));
  if (error instanceof BannerNoEncontrado) return res.status(404).json(errorResponse('No existe ese banner'));
  if (error instanceof BannersDirNoConfigurado) return res.status(503).json(errorResponse(error.message));
  console.error(defecto, error);
  res.status(500).json(errorResponse(defecto));
};

/** GET /api/anunciantes/mis-banners */
export const misBanners = async (req: Request, res: Response) => {
  try {
    res.json(successResponse(await listarBannersAnunciante(req.anunciante!.id)));
  } catch (error) {
    manejarError(res, error, 'No se pudieron obtener tus banners');
  }
};

/** POST /api/anunciantes/mis-banners (multipart: imagen + posicion, idioma, enlace) */
export const subirBanner = async (req: Request, res: Response) => {
  const buf = req.file?.buffer;
  if (!buf) return res.status(400).json(errorResponse('Falta la imagen del banner'));
  if (!pareceImagen(buf) && !pareceGif(buf)) return res.status(400).json(errorResponse('El archivo no parece una imagen válida (JPG, PNG, WEBP o GIF)'));
  try {
    const id = await crearBannerAnunciante(
      req.anunciante!.id,
      {
        posicion: typeof req.body?.posicion === 'string' ? req.body.posicion : undefined,
        idioma: typeof req.body?.idioma === 'string' ? req.body.idioma : undefined,
        enlace: typeof req.body?.enlace === 'string' ? req.body.enlace : undefined,
      },
      buf
    );
    res.status(201).json(successResponse({ id }, 'Banner subido'));
  } catch (error) {
    manejarError(res, error, 'No se pudo subir el banner');
  }
};

/** POST /api/anunciantes/mis-banners/:id/eliminar */
export const borrarBanner = async (req: Request, res: Response) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json(errorResponse('Id inválido'));
  try {
    await eliminarBannerAnunciante(req.anunciante!.id, id);
    res.json(successResponse(null, 'Banner eliminado'));
  } catch (error) {
    manejarError(res, error, 'No se pudo eliminar el banner');
  }
};
