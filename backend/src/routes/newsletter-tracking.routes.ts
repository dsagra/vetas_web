import { Router } from 'express';
import { pixel, click } from '../controllers/newsletter-tracking.controller';

const router = Router();

// Públicas a propósito: las pega el cliente de mail de quien recibe el newsletter, nunca un pedido
// autenticado (no hay forma de mandar un x-admin-key desde ahí).
router.get('/pixel', pixel);
router.get('/click', click);

export default router;
