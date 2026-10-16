import { Request, Response } from 'express';
import { successResponse, errorResponse } from '../utils/response.utils';
import { ClientesDirNoConfigurado } from '../utils/mediaFs';
import { uploadProducto, uploadLogo, conSubida as envolverSubida } from '../middlewares/upload';
import {
  listarRubrosSelector,
  listarProductos,
  crearProducto,
  actualizarProducto,
  eliminarProducto,
  moverProducto,
  ValidacionProducto,
  LimiteProductosAlcanzado,
  DestacadosAlcanzado,
  ProductoNoEncontrado,
} from '../services/anunciante-productos.service';

export const conSubida = envolverSubida(uploadProducto);
export const conSubidaLogo = envolverSubida(uploadLogo);

const manejarError = (res: Response, error: unknown, defecto: string) => {
  if (error instanceof ValidacionProducto || error instanceof LimiteProductosAlcanzado || error instanceof DestacadosAlcanzado) {
    return res.status(400).json(errorResponse(error.message));
  }
  if (error instanceof ProductoNoEncontrado) return res.status(404).json(errorResponse('No existe ese producto'));
  if (error instanceof ClientesDirNoConfigurado) return res.status(503).json(errorResponse(error.message));
  console.error(defecto, error);
  res.status(500).json(errorResponse(defecto));
};

const archivo = (req: Request, campo: 'imagen' | 'catalogo'): Buffer | null => {
  const files = req.files as Record<string, Express.Multer.File[]> | undefined;
  return files?.[campo]?.[0]?.buffer ?? null;
};

/** multer deja los campos de texto del multipart en req.body, todos como string: se arma acá un objeto
 *  explícito (no se le pasa req.body entero al service) para no depender de qué más pueda venir en el form. */
const datosDeBody = (req: Request) => ({
  rubro: typeof req.body?.rubro === 'string' ? req.body.rubro : undefined,
  descripcion: typeof req.body?.descripcion === 'string' ? req.body.descripcion : undefined,
  descripcionEn: typeof req.body?.descripcionEn === 'string' ? req.body.descripcionEn : undefined,
  descripcionBr: typeof req.body?.descripcionBr === 'string' ? req.body.descripcionBr : undefined,
  video: typeof req.body?.video === 'string' ? req.body.video : undefined,
  quitarCatalogo: req.body?.quitarCatalogo === 'true' || req.body?.quitarCatalogo === '1',
  destacado: req.body?.destacado !== undefined ? req.body.destacado === 'true' || req.body.destacado === '1' : undefined,
  slider: req.body?.slider !== undefined ? req.body.slider === 'true' || req.body.slider === '1' : undefined,
});

/** GET /api/anunciantes/rubros — lista para el selector de categoría del formulario de productos. */
export const rubros = async (_req: Request, res: Response) => {
  try {
    res.json(successResponse(await listarRubrosSelector()));
  } catch (error) {
    manejarError(res, error, 'No se pudieron obtener los rubros');
  }
};

/** GET /api/anunciantes/productos */
export const productos = async (req: Request, res: Response) => {
  try {
    res.json(successResponse(await listarProductos(req.anunciante!.id)));
  } catch (error) {
    manejarError(res, error, 'No se pudieron obtener tus productos');
  }
};

/** POST /api/anunciantes/productos (multipart: imagen requerida, catalogo opcional, + rubro/descripcion/video) */
export const crear = async (req: Request, res: Response) => {
  const imagenBuf = archivo(req, 'imagen');
  if (!imagenBuf) return res.status(400).json(errorResponse('Falta la foto del producto'));
  try {
    const producto = await crearProducto(req.anunciante!.id, datosDeBody(req), imagenBuf, archivo(req, 'catalogo'));
    res.status(201).json(successResponse(producto, 'Producto agregado'));
  } catch (error) {
    manejarError(res, error, 'No se pudo agregar el producto');
  }
};

/** POST /api/anunciantes/productos/:id (multipart, todo opcional) */
export const actualizar = async (req: Request, res: Response) => {
  const fotoId = parseInt(req.params.id, 10);
  if (!Number.isInteger(fotoId)) return res.status(400).json(errorResponse('Id de producto inválido'));
  try {
    await actualizarProducto(req.anunciante!.id, fotoId, datosDeBody(req), archivo(req, 'imagen'), archivo(req, 'catalogo'));
    res.json(successResponse(null, 'Producto actualizado'));
  } catch (error) {
    manejarError(res, error, 'No se pudo actualizar el producto');
  }
};

/** POST /api/anunciantes/productos/:id/eliminar (no DELETE: ver nota de método en anunciantes.routes.ts) */
export const eliminar = async (req: Request, res: Response) => {
  const fotoId = parseInt(req.params.id, 10);
  if (!Number.isInteger(fotoId)) return res.status(400).json(errorResponse('Id de producto inválido'));
  try {
    await eliminarProducto(req.anunciante!.id, fotoId);
    res.json(successResponse(null, 'Producto eliminado'));
  } catch (error) {
    manejarError(res, error, 'No se pudo eliminar el producto');
  }
};

/** POST /api/anunciantes/productos/:id/mover { direccion: 'arriba' | 'abajo' } */
export const mover = async (req: Request, res: Response) => {
  const fotoId = parseInt(req.params.id, 10);
  const direccion = req.body?.direccion;
  if (!Number.isInteger(fotoId)) return res.status(400).json(errorResponse('Id de producto inválido'));
  if (direccion !== 'arriba' && direccion !== 'abajo') return res.status(400).json(errorResponse('Dirección inválida'));
  try {
    await moverProducto(req.anunciante!.id, fotoId, direccion);
    res.json(successResponse(null));
  } catch (error) {
    manejarError(res, error, 'No se pudo mover el producto');
  }
};
