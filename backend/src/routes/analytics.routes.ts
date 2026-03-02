import { Router } from 'express';
import * as analyticsController from '../controllers/analytics.controller';

const router = Router();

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
 * @route   POST /api/analytics/batch
 * @desc    Registrar múltiples eventos en batch
 * @access  Public
 */
router.post('/batch', analyticsController.trackBatch);

export default router;
