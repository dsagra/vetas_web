import { Router } from 'express';
import { healthCheck, databaseCheck, imagenesCheck, clienteCheck } from '../controllers/health.controller';

const router = Router();

/**
 * @route   GET /api/health
 * @desc    Verificar estado del servidor
 * @access  Public
 */
router.get('/', healthCheck);

/**
 * @route   GET /api/health/database
 * @desc    Verificar conexión a la base de datos
 * @access  Public
 */
router.get('/database', databaseCheck);

/**
 * @route   GET /api/health/imagenes
 * @desc    Verificar que sharp (optimización de imágenes de revistas) carga
 * @access  Public
 */
router.get('/imagenes', imagenesCheck);

/**
 * @route   GET /api/health/cliente
 * @desc    IP que la API ve para quien consulta (verifica el registro de estadísticas)
 * @access  Public
 */
router.get('/cliente', clienteCheck);

export default router;
