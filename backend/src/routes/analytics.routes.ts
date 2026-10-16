import { Router } from 'express';
import * as analyticsController from '../controllers/analytics.controller';
import { usuarioOpcional } from '../middlewares/usuarioAuth';

const router = Router();

// Adjunta req.usuario si hay sesión (cookie), sin bloquear a quien no la tenga: el tracking sigue
// funcionando igual para visitantes anónimos, pero trackSession usa esto para asociar la sesión a la
// cuenta cuando corresponde (ver analytics.controller.ts).
router.use(usuarioOpcional);

/**
 * @route   POST /api/analytics/session
 * @desc    Iniciar o actualizar sesión de usuario
 * @access  Public
 */
router.post('/session', analyticsController.trackSession);

/**
 * @route   POST /api/analytics/event
 * @desc    Registrar evento genérico
 * @access  Public
 */
router.post('/event', analyticsController.trackEvent);

/**
 * @route   POST /api/analytics/banner/impression
 * @desc    Registrar impresión de banner
 * @access  Public
 */
router.post('/banner/impression', analyticsController.trackBannerImpression);

/**
 * @route   POST /api/analytics/banner/click
 * @desc    Registrar click en banner
 * @access  Public
 */
router.post('/banner/click', analyticsController.trackBannerClick);

/**
 * @route   POST /api/analytics/news/view
 * @desc    Registrar vista de noticia
 * @access  Public
 */
router.post('/news/view', analyticsController.trackNewsView);

/**
 * @route   POST /api/analytics/news/click
 * @desc    Registrar click en noticia
 * @access  Public
 */
router.post('/news/click', analyticsController.trackNewsClick);

/**
 * @route   POST /api/analytics/client/action
 * @desc    Registrar acción de cliente (web, redes sociales, etc.)
 * @access  Public
 */
router.post('/client/action', analyticsController.trackClientAction);

/**
 * @route   POST /api/analytics/company/view
 * @desc    Registrar que se vio la ficha de una empresa, y desde dónde (revista, guía, noticias, búsqueda...)
 * @access  Public
 */
router.post('/company/view', analyticsController.trackCompanyView);

/**
 * @route   POST /api/analytics/batch
 * @desc    Registrar múltiples eventos en batch
 * @access  Public
 */
router.post('/batch', analyticsController.trackBatch);

export default router;
