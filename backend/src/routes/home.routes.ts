import { Router } from 'express';
import { home } from '../controllers/home.controller';

const router = Router();

/** GET /api/home?lang=es|en|br — todo lo que necesita la página de inicio, salvo los banners */
router.get('/', home);

export default router;
