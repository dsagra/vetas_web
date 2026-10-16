import { Router } from 'express';
import { list, detail, registerView } from '../controllers/noticias.controller';

const router = Router();

/** GET /api/noticias?lang=es|en|br&page=1&limit=9 — listado paginado */
router.get('/', list);

/** GET /api/noticias/:id?lang=es|en|br — detalle con galería y relacionadas */
router.get('/:id', detail);

/** POST /api/noticias/:id/visita  { fuente?: web|newsletter|facebook|otra|search } */
router.post('/:id/visita', registerView);

export default router;
