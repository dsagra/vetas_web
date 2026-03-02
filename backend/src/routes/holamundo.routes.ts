import { Router } from 'express';
import { holaMundo } from '../controllers/holamundo.controller';

const router = Router();

/**
 * @route   GET /api/holamundo
 * @desc    Endpoint de prueba Hola Mundo
 * @access  Public
 */
router.get('/', holaMundo);

export default router;
