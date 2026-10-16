import { Router } from 'express';
import { list } from '../controllers/ferias.controller';

const router = Router();

/** GET /api/ferias?page=1&limit=12&q=texto — ferias próximas y en curso, por fecha de inicio */
router.get('/', list);

export default router;
