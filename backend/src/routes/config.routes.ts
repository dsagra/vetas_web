import { Router } from 'express';
import { getConfig } from '../controllers/config.controller';

const router = Router();

/** GET /api/config — IDs de las ediciones vigentes (para el menú) */
router.get('/', getConfig);

export default router;
