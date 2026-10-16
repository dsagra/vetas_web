import { Router } from 'express';
import { chat } from '../controllers/vetas-ia.controller';

const router = Router();

/** POST /api/vetas-ia/chat — asistente de proyectos (materiales + proveedores de la guía) */
router.post('/chat', chat);

export default router;
