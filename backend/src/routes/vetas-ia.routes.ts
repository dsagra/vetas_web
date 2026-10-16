import { Router } from 'express';
import { chat, clic, sesion } from '../controllers/vetas-ia.controller';
import { requireUsuario } from '../middlewares/usuarioAuth';

const router = Router();

// VETAS IA es solo para visitantes registrados (login con Google): todo lo de acá exige la sesión del sitio
router.use(requireUsuario);

/** POST /api/vetas-ia/sesion — canjea el reCAPTCHA por una sesión del chat */
router.post('/sesion', sesion);

/** POST /api/vetas-ia/chat — asistente de proyectos (materiales + proveedores de la guía) */
router.post('/chat', chat);

/** POST /api/vetas-ia/clic — clic en un proveedor recomendado (medición) */
router.post('/clic', clic);

export default router;
