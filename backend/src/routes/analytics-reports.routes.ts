import { Router } from 'express';
import * as reportsController from '../controllers/analytics-reports.controller';
import { requireAdminKey } from '../middlewares/adminAuth';

const router = Router();

// Estas rutas devuelven estadísticas por cliente: antes no tenían ninguna autenticación.
router.use(requireAdminKey);

/**
 * @route   GET /api/analytics/reports/banners/:client_id
 * @desc    Obtener estadísticas de banners para un cliente
 * @query   ?start_date=YYYY-MM-DD&end_date=YYYY-MM-DD&banner_id=123
 * @access  Public (Agregar autenticación en producción)
 */
router.get('/banners/:client_id', reportsController.getBannerStats);

/**
 * @route   GET /api/analytics/reports/client/:client_id/daily
 * @desc    Obtener estadísticas diarias de un cliente
 * @query   ?start_date=YYYY-MM-DD&end_date=YYYY-MM-DD
 * @access  Public (Agregar autenticación en producción)
 */
router.get('/client/:client_id/daily', reportsController.getClientDailyStats);

/**
 * @route   GET /api/analytics/reports/client/:client_id/summary
 * @desc    Obtener resumen general de un cliente
 * @query   ?start_date=YYYY-MM-DD&end_date=YYYY-MM-DD
 * @access  Public (Agregar autenticación en producción)
 */
router.get('/client/:client_id/summary', reportsController.getClientSummary);

/**
 * @route   GET /api/analytics/reports/client/:client_id/actions
 * @desc    Obtener estadísticas de acciones de un cliente
 * @query   ?start_date=YYYY-MM-DD&end_date=YYYY-MM-DD&action_type=website
 * @access  Public (Agregar autenticación en producción)
 */
router.get('/client/:client_id/actions', reportsController.getClientActionStats);

/**
 * @route   GET /api/analytics/reports/news/top
 * @desc    Obtener top noticias por vistas
 * @query   ?limit=10&start_date=YYYY-MM-DD&end_date=YYYY-MM-DD
 * @access  Public
 */
router.get('/news-top', reportsController.getTopNews);

/**
 * @route   GET /api/analytics/reports/news/:news_id
 * @desc    Obtener estadísticas de una noticia específica
 * @query   ?start_date=YYYY-MM-DD&end_date=YYYY-MM-DD
 * @access  Public (Agregar autenticación en producción)
 */
router.get('/news/:news_id', reportsController.getNewsStats);

/**
 * @route   GET /api/analytics/reports/news
 * @desc    Obtener estadísticas de todas las noticias
 * @query   ?start_date=YYYY-MM-DD&end_date=YYYY-MM-DD
 * @access  Public (Agregar autenticación en producción)
 */
router.get('/news', reportsController.getNewsStats);

/**
 * @route   GET /api/analytics/reports/sessions
 * @desc    Obtener estadísticas de sesiones
 * @query   ?start_date=YYYY-MM-DD&end_date=YYYY-MM-DD
 * @access  Public (Agregar autenticación en producción)
 */
router.get('/sessions', reportsController.getSessionStats);

export default router;
