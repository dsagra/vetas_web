import { Router } from 'express';
import { elegir, elegirLote } from '../controllers/banners.controller';

const router = Router();

/** GET /api/banners?posicion=hero|cuerpo&ancho=&lang= — el próximo banner a mostrar en esa posición */
router.get('/', elegir);

/** POST /api/banners/batch { lang, items } — varios banners en una sola ida y vuelta (ver home) */
router.post('/batch', elegirLote);

export default router;
