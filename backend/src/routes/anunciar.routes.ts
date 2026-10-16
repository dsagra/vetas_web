import { Router } from 'express';
import { enviar } from '../controllers/anunciar.controller';

const router = Router();

/** POST /api/anunciar — formulario "Anunciá con nosotros" de la home (reCAPTCHA) */
router.post('/', enviar);

export default router;
