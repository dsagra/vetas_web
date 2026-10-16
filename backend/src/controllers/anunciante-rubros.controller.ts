import { Request, Response } from 'express';
import { successResponse, errorResponse } from '../utils/response.utils';
import { listarArbolCompleto, listarSeleccionados, guardarSeleccion, RubroInvalido } from '../services/anunciante-rubros.service';

/** GET /api/anunciantes/rubros-guia — el árbol completo de la Guía + en cuáles está anotado el cliente. */
export const rubrosGuia = async (req: Request, res: Response) => {
  try {
    const [arbol, seleccionados] = await Promise.all([listarArbolCompleto(), listarSeleccionados(req.anunciante!.id)]);
    res.json(successResponse({ arbol, seleccionados }));
  } catch (error) {
    console.error('Error en GET /api/anunciantes/rubros-guia:', error);
    res.status(500).json(errorResponse('No se pudieron obtener tus rubros'));
  }
};

/** POST /api/anunciantes/rubros-guia { rubros: number[] } — reemplaza toda la selección del cliente.
 *  POST y no PUT: ver el comentario sobre <Limit PUT DELETE> en anunciantes.routes.ts. */
export const guardarRubrosGuia = async (req: Request, res: Response) => {
  const rubros = req.body?.rubros;
  if (!Array.isArray(rubros) || !rubros.every((x) => typeof x === 'number')) {
    return res.status(400).json(errorResponse('Formato inválido: se espera { rubros: number[] }'));
  }
  try {
    await guardarSeleccion(req.anunciante!.id, rubros);
    res.json(successResponse(null, 'Rubros actualizados'));
  } catch (error) {
    if (error instanceof RubroInvalido) return res.status(400).json(errorResponse(error.message));
    console.error('Error en POST /api/anunciantes/rubros-guia:', error);
    res.status(500).json(errorResponse('No se pudieron guardar los rubros'));
  }
};
