import { Router } from 'express';
import { suscribir, baja } from '../controllers/suscripcion.controller';

const router = Router();

/** POST /api/suscripcion — alta al newsletter (reCAPTCHA) */
router.post('/', suscribir);

/** POST /api/suscripcion/baja { token } */
router.post('/baja', baja);

export default router;
