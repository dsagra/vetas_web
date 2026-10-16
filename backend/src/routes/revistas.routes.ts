import { Router } from 'express';
import { anteriores, detalle, imagen, listado, vista } from '../controllers/revistas.controller';

const router = Router();

/** GET /api/revistas?lang=es|en|br — todas las ediciones (número, mes, cantidad de páginas) */
router.get('/', listado);

/** GET /api/revistas/anteriores — antes de /:id, si no "anteriores" matchea como si fuera un ID */
router.get('/anteriores', anteriores);

/** GET /api/revistas/:id?lang=es|en|br — páginas, índice y zonas clicables de una edición */
router.get('/:id', detalle);

/** GET /api/revistas/:id/paginas/:n/(thumb|medium|large).webp — imagen optimizada de una página */
router.get('/:id/paginas/:n/:archivo', imagen);

/** POST /api/revistas/:id/paginas/:n/vista — cuenta la visualización de una página */
router.post('/:id/paginas/:n/vista', vista);

export default router;
