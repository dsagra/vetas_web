import { Router } from 'express';
import { chat, sesion } from '../controllers/vetas-ia.controller';

const router = Router();

/** POST /api/vetas-ia/sesion — canjea el reCAPTCHA por una sesión del chat */
router.post('/sesion', sesion);

/** POST /api/vetas-ia/chat — asistente de proyectos (materiales + proveedores de la guía) */
router.post('/chat', chat);

export default router;
