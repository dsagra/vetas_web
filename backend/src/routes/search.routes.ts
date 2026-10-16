import { Router } from 'express';
import { buscar } from '../controllers/search.controller';

const router = Router();

/** GET /api/search?q=&lang=es|en|br&page=&limit= — buscador global del sitio */
router.get('/', buscar);

export default router;
