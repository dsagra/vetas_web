import { Request, Response } from 'express';
import * as admin from '../services/suscripcion-admin.service';
import { errorResponse, successResponse } from '../utils/response.utils';

/** GET /api/admin/suscripcion/estadisticas */
export const estadisticas = async (_req: Request, res: Response) => {
  try {
    res.json(successResponse(await admin.estadisticas()));
  } catch (error) {
    console.error('Error obteniendo estadísticas de SUSCRIPTORES:', error);
    res.status(500).json(errorResponse('No se pudieron obtener las estadísticas'));
  }
};

/** GET /api/admin/suscripcion/lista?q=&ip=&activo=&limit=&offset=&orden= */
export const lista = async (req: Request, res: Response) => {
  const limit = Math.min(parseInt(String(req.query.limit ?? '50'), 10) || 50, 200);
  const offset = Math.max(parseInt(String(req.query.offset ?? '0'), 10) || 0, 0);
  const activo = req.query.activo === '1' ? true : req.query.activo === '0' ? false : undefined;
  const orden = req.query.orden === 'antiguos' ? 'antiguos' : 'recientes';
  try {
    const r = await admin.listar({
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      ip: typeof req.query.ip === 'string' ? req.query.ip : undefined,
      activo,
      limit,
      offset,
      orden,
    });
    res.json(successResponse(r));
  } catch (error) {
    console.error('Error listando SUSCRIPTORES:', error);
    res.status(500).json(errorResponse('No se pudo obtener el listado'));
  }
};

/** POST /api/admin/suscripcion/desactivar { ids: number[] } */
export const desactivar = async (req: Request, res: Response) => {
  try {
    const cantidad = await admin.desactivar(req.body?.ids);
    res.json(successResponse({ cantidad }, `${cantidad} suscriptor(es) desactivado(s)`));
  } catch (error) {
    console.error('Error desactivando suscriptores:', error);
    res.status(500).json(errorResponse('No se pudo desactivar'));
  }
};

/** POST /api/admin/suscripcion/eliminar { ids: number[] } */
export const eliminar = async (req: Request, res: Response) => {
  try {
    const cantidad = await admin.eliminar(req.body?.ids);
    res.json(successResponse({ cantidad }, `${cantidad} suscriptor(es) eliminado(s)`));
  } catch (error) {
    console.error('Error eliminando suscriptores:', error);
    res.status(500).json(errorResponse('No se pudo eliminar'));
  }
};

/** GET /api/admin/suscripcion/tabla/:nombre — solo lectura, para diseñar un import nuevo. */
export const describirTabla = async (req: Request, res: Response) => {
  try {
    res.json(successResponse(await admin.describirTabla(req.params.nombre)));
  } catch (error) {
    console.error('Error describiendo tabla:', error);
    res.status(400).json(errorResponse('No se pudo describir la tabla'));
  }
};

/** GET /api/admin/suscripcion/tabla/:nombre/distribucion?campo=X — solo lectura. */
export const distribucionDeValores = async (req: Request, res: Response) => {
  const campo = String(req.query.campo ?? '');
  try {
    res.json(successResponse(await admin.distribucionDeValores(req.params.nombre, campo)));
  } catch (error) {
    console.error('Error obteniendo distribución:', error);
    res.status(400).json(errorResponse('No se pudo calcular la distribución'));
  }
};

/** GET /api/admin/suscripcion/importar-usuarios/preview — no escribe nada. */
export const previewImportarUsuarios = async (_req: Request, res: Response) => {
  try {
    res.json(successResponse(await admin.previewImportarUsuarios()));
  } catch (error) {
    console.error('Error en preview de importación de USUARIOS:', error);
    res.status(500).json(errorResponse('No se pudo calcular la importación'));
  }
};

/** POST /api/admin/suscripcion/importar-usuarios — ejecuta la importación. */
export const importarUsuarios = async (_req: Request, res: Response) => {
  try {
    const r = await admin.importarUsuarios();
    const msg = r.fallidos > 0
      ? `${r.importados} importado(s), ${r.fallidos} fallaron (correr de nuevo retoma solo lo que falta)`
      : `${r.importados} suscriptor(es) importado(s) desde USUARIOS`;
    res.json(successResponse(r, msg));
  } catch (error) {
    console.error('Error importando USUARIOS a SUSCRIPTORES:', error);
    res.status(500).json(errorResponse('No se pudo importar'));
  }
};

/** GET /api/admin/suscripcion/importar-emails/preview — no escribe nada. */
export const previewImportarEmails = async (_req: Request, res: Response) => {
  try {
    res.json(successResponse(await admin.previewImportarEmails()));
  } catch (error) {
    console.error('Error en preview de importación de EMAILS:', error);
    res.status(500).json(errorResponse('No se pudo calcular la importación'));
  }
};

/** POST /api/admin/suscripcion/importar-emails — ejecuta la importación. */
export const importarEmails = async (_req: Request, res: Response) => {
  try {
    const r = await admin.importarEmails();
    const msg = r.fallidos > 0
      ? `${r.importados} importado(s), ${r.fallidos} fallaron (correr de nuevo retoma solo lo que falta)`
      : `${r.importados} suscriptor(es) importado(s) desde EMAILS`;
    res.json(successResponse(r, msg));
  } catch (error) {
    console.error('Error importando EMAILS a SUSCRIPTORES:', error);
    res.status(500).json(errorResponse('No se pudo importar'));
  }
};
