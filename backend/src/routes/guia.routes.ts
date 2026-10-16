import { Router } from 'express';
import { arbol, resultados, buscar } from '../controllers/guia.controller';

const router = Router();

/** GET /api/guia/categorias?lang=es|en|br — árbol de familias y subcategorías */
router.get('/categorias', arbol);

/** GET /api/guia/buscar?q=&lang=&pais=&page= — buscador de empresas y productos */
router.get('/buscar', buscar);

/** GET /api/guia/categorias/:id?lang=&producto=&pais=&page= — resultados de una categoría */
router.get('/categorias/:id', resultados);

export default router;
