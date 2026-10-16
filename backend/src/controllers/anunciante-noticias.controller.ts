import { Request, Response } from 'express';
import { successResponse, errorResponse } from '../utils/response.utils';
import { NotasDirNoConfigurado } from '../utils/mediaFs';
import { uploadNoticia, conSubida as envolverSubida } from '../middlewares/upload';
import {
  listarNoticiasAnunciante,
  crearNoticia,
  actualizarNoticia,
  eliminarNoticia,
  ValidacionNoticia,
  LimiteNoticiasAlcanzado,
  NoticiaNoEncontrada,
} from '../services/anunciante-noticias.service';

export const conSubidaNoticia = envolverSubida(uploadNoticia);

const manejarError = (res: Response, error: unknown, defecto: string) => {
  if (error instanceof ValidacionNoticia || error instanceof LimiteNoticiasAlcanzado) return res.status(400).json(errorResponse(error.message));
  if (error instanceof NoticiaNoEncontrada) return res.status(404).json(errorResponse('No existe esa noticia'));
  if (error instanceof NotasDirNoConfigurado) return res.status(503).json(errorResponse(error.message));
  console.error(defecto, error);
  res.status(500).json(errorResponse(defecto));
};

/** multer deja los campos de texto del multipart en req.body, todos como string: se arma acá un objeto
 *  explícito (no se le pasa req.body entero al service), mismo patrón que anunciante-productos.controller.ts. */
const datosDeBody = (req: Request) => ({
  titulo: typeof req.body?.titulo === 'string' ? req.body.titulo : undefined,
  copete: typeof req.body?.copete === 'string' ? req.body.copete : undefined,
  cuerpo: typeof req.body?.cuerpo === 'string' ? req.body.cuerpo : undefined,
  tituloEn: typeof req.body?.tituloEn === 'string' ? req.body.tituloEn : undefined,
  copeteEn: typeof req.body?.copeteEn === 'string' ? req.body.copeteEn : undefined,
  cuerpoEn: typeof req.body?.cuerpoEn === 'string' ? req.body.cuerpoEn : undefined,
  tituloBr: typeof req.body?.tituloBr === 'string' ? req.body.tituloBr : undefined,
  copeteBr: typeof req.body?.copeteBr === 'string' ? req.body.copeteBr : undefined,
  cuerpoBr: typeof req.body?.cuerpoBr === 'string' ? req.body.cuerpoBr : undefined,
});

/** GET /api/anunciantes/noticias */
export const noticias = async (req: Request, res: Response) => {
  try {
    res.json(successResponse(await listarNoticiasAnunciante(req.anunciante!.id)));
  } catch (error) {
    manejarError(res, error, 'No se pudieron obtener tus noticias');
  }
};

/** POST /api/anunciantes/noticias (multipart: imagen requerida + título/copete/cuerpo, cada uno en los
 *  3 idiomas, mismo criterio que "Mis datos" y "Mis productos": cada idioma es independiente, no se
 *  traduce solo). Se publica al instante, sin revisión — ver el comentario al principio del service. */
export const crear = async (req: Request, res: Response) => {
  const buf = req.file?.buffer;
  if (!buf) return res.status(400).json(errorResponse('Falta la foto de portada de la noticia'));

  try {
    const noticia = await crearNoticia(req.anunciante!.id, datosDeBody(req), buf);
    res.status(201).json(successResponse(noticia, 'Noticia publicada'));
  } catch (error) {
    manejarError(res, error, 'No se pudo publicar la noticia');
  }
};

/** POST /api/anunciantes/noticias/:id (multipart, todo opcional incluida la imagen) */
export const actualizar = async (req: Request, res: Response) => {
  const notaId = parseInt(req.params.id, 10);
  if (!Number.isInteger(notaId)) return res.status(400).json(errorResponse('Id de noticia inválido'));
  try {
    await actualizarNoticia(req.anunciante!.id, notaId, datosDeBody(req), req.file?.buffer ?? null);
    res.json(successResponse(null, 'Noticia actualizada'));
  } catch (error) {
    manejarError(res, error, 'No se pudo actualizar la noticia');
  }
};

/** POST /api/anunciantes/noticias/:id/eliminar (no DELETE: la regla vieja de Apache que bloquea
 *  PUT/DELETE en todo el sitio, ver la nota en anunciantes.routes.ts). */
export const eliminar = async (req: Request, res: Response) => {
  const notaId = parseInt(req.params.id, 10);
  if (!Number.isInteger(notaId)) return res.status(400).json(errorResponse('Id de noticia inválido'));
  try {
    await eliminarNoticia(req.anunciante!.id, notaId);
    res.json(successResponse(null, 'Noticia eliminada'));
  } catch (error) {
    manejarError(res, error, 'No se pudo eliminar la noticia');
  }
};
