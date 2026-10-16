import { Router } from 'express';
import { enviar } from '../controllers/contacto.controller';

const router = Router();

/** POST /api/contacto — formulario de contacto general del sitio (reCAPTCHA) */
router.post('/', enviar);

export default router;
