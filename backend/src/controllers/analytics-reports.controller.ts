import { Request, Response } from 'express';
import sequelize from '../config/database';
import { QueryTypes } from 'sequelize';

/**
 * Obtener estadísticas de banners para un cliente
 */
export const getBannerStats = async (req: Request, res: Response) => {
  try {
    const { client_id } = req.params;
    const { start_date, end_date, banner_id } = req.query;

    let whereClause = 'WHERE bi.client_id = :client_id';
    const params: any = { client_id };

    if (start_date) {
      whereClause += ' AND bi.timestamp >= :start_date';
      params.start_date = start_date;
    }

    if (end_date) {
      whereClause += ' AND bi.timestamp <= :end_date';
      params.end_date = end_date;
    }

    if (banner_id) {
      whereClause += ' AND bi.banner_id = :banner_id';
      params.banner_id = banner_id;
    }

    const query = `
      SELECT 
        bi.banner_id,
        COUNT(DISTINCT bi.id) as impressions,
        COUNT(DISTINCT bc.id) as clicks,
        COUNT(DISTINCT bi.session_id) as unique_visitors,
        ROUND((COUNT(DISTINCT bc.id) / NULLIF(COUNT(DISTINCT bi.id), 0)) * 100, 2) as ctr_percentage,
        SUM(bi.time_visible_ms) / 1000 as total_time_visible_seconds
      FROM ANALYTICS_BANNER_IMPRESSIONS bi
      LEFT JOIN ANALYTICS_BANNER_CLICKS bc ON bi.banner_id = bc.banner_id 
        AND DATE(bi.timestamp) = DATE(bc.timestamp)
        AND bi.session_id = bc.session_id
      ${whereClause}
      GROUP BY bi.banner_id
    `;

    const stats = await sequelize.query(query, {
      replacements: params,
      type: QueryTypes.SELECT,
    });

    res.status(200).json({
      success: true,
      data: stats,
    });
  } catch (error) {
    console.error('Error getting banner stats:', error);
    res.status(500).json({
      success: false,
      message: 'Error al obtener estadísticas de banners',
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * Obtener estadísticas detalladas por día para un cliente
 */
export const getClientDailyStats = async (req: Request, res: Response) => {
  try {
    const { client_id } = req.params;
    const { start_date, end_date } = req.query;

    let whereClause = 'WHERE client_id = :client_id';
    const params: any = { client_id };

    if (start_date) {
      whereClause += ' AND date >= :start_date';
      params.start_date = start_date;
    }

    if (end_date) {
      whereClause += ' AND date <= :end_date';
      params.end_date = end_date;
    }

    const query = `
      SELECT *
      FROM ANALYTICS_CLIENT_DAILY_SUMMARY
      ${whereClause}
      ORDER BY date DESC
    `;

    const stats = await sequelize.query(query, {
      replacements: params,
      type: QueryTypes.SELECT,
    });

    res.status(200).json({
      success: true,
      data: stats,
    });
  } catch (error) {
    console.error('Error getting client daily stats:', error);
    res.status(500).json({
      success: false,
      message: 'Error al obtener estadísticas diarias del cliente',
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * Obtener estadísticas de noticias
 */
export const getNewsStats = async (req: Request, res: Response) => {
  try {
    const { news_id } = req.params;
    const { start_date, end_date } = req.query;

    let whereClause = news_id ? 'WHERE nv.news_id = :news_id' : '';
    const params: any = news_id ? { news_id } : {};

    if (start_date) {
      whereClause += whereClause ? ' AND' : 'WHERE';
      whereClause += ' nv.timestamp >= :start_date';
      params.start_date = start_date;
    }

    if (end_date) {
      whereClause += whereClause ? ' AND' : 'WHERE';
      whereClause += ' nv.timestamp <= :end_date';
      params.end_date = end_date;
    }

    const query = `
      SELECT 
        nv.news_id,
        COUNT(DISTINCT nv.id) as total_views,
        COUNT(DISTINCT nc.id) as total_clicks,
        COUNT(DISTINCT nv.session_id) as unique_viewers,
        AVG(nv.time_on_page_ms) / 1000 as avg_time_on_page_seconds,
        AVG(nv.scroll_depth) as avg_scroll_depth,
        AVG(nv.read_completion) as avg_read_completion
      FROM ANALYTICS_NEWS_VIEWS nv
      LEFT JOIN ANALYTICS_NEWS_CLICKS nc ON nv.news_id = nc.news_id 
        AND DATE(nv.timestamp) = DATE(nc.timestamp)
      ${whereClause}
      GROUP BY nv.news_id
    `;

    const stats = await sequelize.query(query, {
      replacements: params,
      type: QueryTypes.SELECT,
    });

    res.status(200).json({
      success: true,
      data: stats,
    });
  } catch (error) {
    console.error('Error getting news stats:', error);
    res.status(500).json({
      success: false,
      message: 'Error al obtener estadísticas de noticias',
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * Obtener estadísticas de acciones de cliente (web, redes sociales, etc.)
 */
export const getClientActionStats = async (req: Request, res: Response) => {
  try {
    const { client_id } = req.params;
    const { start_date, end_date, action_type } = req.query;

    let whereClause = 'WHERE client_id = :client_id';
    const params: any = { client_id };

    if (start_date) {
      whereClause += ' AND timestamp >= :start_date';
      params.start_date = start_date;
    }

    if (end_date) {
      whereClause += ' AND timestamp <= :end_date';
      params.end_date = end_date;
    }

    if (action_type) {
      whereClause += ' AND action_type = :action_type';
      params.action_type = action_type;
    }

    const query = `
      SELECT 
        action_type,
        COUNT(*) as total_actions,
        COUNT(DISTINCT session_id) as unique_users,
        DATE(timestamp) as date
      FROM ANALYTICS_CLIENT_ACTIONS
      ${whereClause}
      GROUP BY action_type, DATE(timestamp)
      ORDER BY date DESC, total_actions DESC
    `;

    const stats = await sequelize.query(query, {
      replacements: params,
      type: QueryTypes.SELECT,
    });

    res.status(200).json({
      success: true,
      data: stats,
    });
  } catch (error) {
    console.error('Error getting client action stats:', error);
    res.status(500).json({
      success: false,
      message: 'Error al obtener estadísticas de acciones',
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * Obtener resumen general de un cliente
 */
export const getClientSummary = async (req: Request, res: Response) => {
  try {
    const { client_id } = req.params;
    const { start_date, end_date } = req.query;

    let dateFilter = '';
    const params: any = { client_id };

    if (start_date && end_date) {
      dateFilter = 'AND timestamp BETWEEN :start_date AND :end_date';
      params.start_date = start_date;
      params.end_date = end_date;
    }

    const summary = await sequelize.query(
      `
      SELECT 
        (SELECT COUNT(*) FROM ANALYTICS_BANNER_IMPRESSIONS WHERE client_id = :client_id ${dateFilter}) as total_banner_impressions,
        (SELECT COUNT(*) FROM ANALYTICS_BANNER_CLICKS WHERE client_id = :client_id ${dateFilter}) as total_banner_clicks,
        (SELECT COUNT(*) FROM ANALYTICS_CLIENT_ACTIONS WHERE client_id = :client_id ${dateFilter} AND action_type = 'website') as total_website_clicks,
        (SELECT COUNT(*) FROM ANALYTICS_CLIENT_ACTIONS WHERE client_id = :client_id ${dateFilter} AND action_type IN ('facebook', 'instagram', 'linkedin', 'twitter', 'youtube')) as total_social_clicks,
        (SELECT COUNT(DISTINCT session_id) FROM ANALYTICS_BANNER_IMPRESSIONS WHERE client_id = :client_id ${dateFilter}) as unique_visitors,
        (SELECT COUNT(DISTINCT session_id) FROM ANALYTICS_CLIENT_ACTIONS WHERE client_id = :client_id ${dateFilter}) as unique_interactors
      `,
      {
        replacements: params,
        type: QueryTypes.SELECT,
      }
    );

    res.status(200).json({
      success: true,
      data: summary[0],
    });
  } catch (error) {
    console.error('Error getting client summary:', error);
    res.status(500).json({
      success: false,
      message: 'Error al obtener resumen del cliente',
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * Obtener top noticias por vistas
 */
export const getTopNews = async (req: Request, res: Response) => {
  try {
    const { limit = 10, start_date, end_date } = req.query;

    let whereClause = '';
    const params: any = { limit: parseInt(limit as string) };

    if (start_date) {
      whereClause += 'WHERE timestamp >= :start_date';
      params.start_date = start_date;
    }

    if (end_date) {
      whereClause += whereClause ? ' AND' : 'WHERE';
      whereClause += ' timestamp <= :end_date';
      params.end_date = end_date;
    }

    const query = `
      SELECT 
        news_id,
        COUNT(*) as total_views,
        COUNT(DISTINCT session_id) as unique_viewers
      FROM ANALYTICS_NEWS_VIEWS
      ${whereClause}
      GROUP BY news_id
      ORDER BY total_views DESC
      LIMIT :limit
    `;

    const topNews = await sequelize.query(query, {
      replacements: params,
      type: QueryTypes.SELECT,
    });

    res.status(200).json({
      success: true,
      data: topNews,
    });
  } catch (error) {
    console.error('Error getting top news:', error);
    res.status(500).json({
      success: false,
      message: 'Error al obtener top noticias',
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * Obtener estadísticas de sesiones
 */
export const getSessionStats = async (req: Request, res: Response) => {
  try {
    const { start_date, end_date } = req.query;

    let whereClause = '';
    const params: any = {};

    if (start_date) {
      whereClause += 'WHERE session_start >= :start_date';
      params.start_date = start_date;
    }

    if (end_date) {
      whereClause += whereClause ? ' AND' : 'WHERE';
      whereClause += ' session_start <= :end_date';
      params.end_date = end_date;
    }

    const query = `
      SELECT 
        COUNT(*) as total_sessions,
        COUNT(DISTINCT ip_address) as unique_ips,
        AVG(page_views) as avg_page_views,
        AVG(total_events) as avg_events_per_session,
        AVG(TIMESTAMPDIFF(SECOND, session_start, session_end)) as avg_session_duration_seconds,
        device_type,
        language
      FROM ANALYTICS_SESSIONS
      ${whereClause}
      GROUP BY device_type, language
      ORDER BY total_sessions DESC
    `;

    const stats = await sequelize.query(query, {
      replacements: params,
      type: QueryTypes.SELECT,
    });

    res.status(200).json({
      success: true,
      data: stats,
    });
  } catch (error) {
    console.error('Error getting session stats:', error);
    res.status(500).json({
      success: false,
      message: 'Error al obtener estadísticas de sesiones',
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};
