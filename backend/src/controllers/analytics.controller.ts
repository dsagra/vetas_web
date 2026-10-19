import { clientIp } from '../utils/request';
import { paisDeIp } from '../utils/pais';
import { Request, Response } from 'express';
import {
  AnalyticsSession,
  AnalyticsEvent,
  AnalyticsBannerImpression,
  AnalyticsBannerClick,
  AnalyticsNewsView,
  AnalyticsNewsClick,
  AnalyticsClientAction,
  AnalyticsCompanyView,
} from '../models';
import crypto from 'crypto';

/**
 * Generar o validar session_id
 */
const getSessionId = (req: Request): string => {
  const existingSessionId = req.body.session_id || req.query.session_id;
  if (existingSessionId) {
    return existingSessionId as string;
  }
  // Generar nuevo session_id
  return crypto.randomBytes(32).toString('hex');
};

/**
 * Detectar si es un bot
 */
const isBot = (userAgent: string): boolean => {
  const botPatterns = [
    /bot/i,
    /spider/i,
    /crawl/i,
    /slurp/i,
    /mediapartners/i,
    /AhrefsBot/i,
    /SemrushBot/i,
    /msnbot/i,
  ];
  return botPatterns.some((pattern) => pattern.test(userAgent));
};

/**
 * Detectar tipo de dispositivo
 */
const detectDeviceType = (userAgent: string): 'desktop' | 'mobile' | 'tablet' | 'bot' => {
  if (isBot(userAgent)) return 'bot';
  if (/mobile/i.test(userAgent)) return 'mobile';
  if (/tablet|ipad/i.test(userAgent)) return 'tablet';
  return 'desktop';
};

/**
 * Iniciar o actualizar sesión
 */
export const trackSession = async (req: Request, res: Response) => {
  try {
    const {
      referrer,
      landing_page,
      language = 'es',
      country_code,
    } = req.body;

    const session_id = getSessionId(req);
    // clientIp, no req.ip: detrás de Apache/Passenger req.ip es siempre 127.0.0.1 (todas las sesiones quedaban
    // con la misma IP y no se podía analizar ni bloquear tráfico por origen).
    const ip_address = clientIp(req);
    const user_agent = req.headers['user-agent'] || '';
    const is_bot_detected = isBot(user_agent);
    const device_type = detectDeviceType(user_agent);
    // SIEMPRE del lado del servidor (cookie de sesión verificada, ver middlewares/usuarioAuth.ts), nunca
    // de lo que mande el propio navegador en el body — eso se podía falsificar con cualquier ID.
    const user_id = req.usuario?.id;

    // Buscar o crear sesión
    const [session, created] = await AnalyticsSession.findOrCreate({
      where: { session_id },
      defaults: {
        session_id,
        user_id,
        ip_address,
        user_agent,
        referrer,
        landing_page,
        language,
        // El navegador nunca lo manda: se deduce de la IP en el servidor
        country_code: country_code || paisDeIp(ip_address) || undefined,
        device_type,
        is_bot: is_bot_detected,
        session_start: new Date(),
        page_views: 1,
        total_events: 0,
      },
    });

    if (!created) {
      // Actualizar sesión existente. Si se logueó recién a mitad de esta sesión (arrancó anónima), queda
      // asociada de acá en adelante — nunca se "deslogea" una sesión que ya tenía user_id.
      await session.update({
        session_end: new Date(),
        page_views: (session.page_views || 0) + 1,
        ...(user_id && !session.user_id ? { user_id } : {}),
      });
    }

    res.status(200).json({
      success: true,
      session_id: session.session_id,
      is_new_session: created,
    });
  } catch (error) {
    console.error('Error tracking session:', error);
    res.status(500).json({
      success: false,
      message: 'Error al trackear sesión',
    });
  }
};

/**
 * Registrar evento genérico
 */
export const trackEvent = async (req: Request, res: Response) => {
  try {
    const {
      session_id,
      event_type,
      event_category,
      event_action,
      event_label,
      event_value,
      page_url,
      page_title,
      metadata,
    } = req.body;

    if (!session_id || !event_type) {
      return res.status(400).json({
        success: false,
        message: 'session_id y event_type son requeridos',
      });
    }

    const event = await AnalyticsEvent.create({
      session_id,
      event_type,
      event_category,
      event_action,
      event_label,
      event_value,
      page_url,
      page_title,
      metadata,
      timestamp: new Date(),
    });

    // Actualizar contador de eventos en la sesión
    await AnalyticsSession.increment('total_events', {
      where: { session_id },
    });

    res.status(201).json({
      success: true,
      event_id: event.id,
    });
  } catch (error) {
    console.error('Error tracking event:', error);
    res.status(500).json({
      success: false,
      message: 'Error al registrar evento',
    });
  }
};

/**
 * Registrar impresión de banner
 */
export const trackBannerImpression = async (req: Request, res: Response) => {
  try {
    const {
      session_id,
      banner_id,
      client_id,
      position,
      page_url,
      viewport_visible = true,
    } = req.body;

    if (!session_id || !banner_id || !client_id) {
      return res.status(400).json({
        success: false,
        message: 'session_id, banner_id y client_id son requeridos',
      });
    }

    const impression = await AnalyticsBannerImpression.create({
      session_id,
      banner_id,
      client_id,
      position,
      page_url,
      viewport_visible,
      timestamp: new Date(),
    });

    res.status(201).json({
      success: true,
      impression_id: impression.id,
    });
  } catch (error) {
    console.error('Error tracking banner impression:', error);
    res.status(500).json({
      success: false,
      message: 'Error al registrar impresión de banner',
    });
  }
};

/**
 * Registrar click en banner
 */
export const trackBannerClick = async (req: Request, res: Response) => {
  try {
    const {
      session_id,
      banner_id,
      client_id,
      impression_id,
      click_type = 'internal',
      destination_url,
      page_url,
    } = req.body;

    if (!session_id || !banner_id || !client_id) {
      return res.status(400).json({
        success: false,
        message: 'session_id, banner_id y client_id son requeridos',
      });
    }

    const click = await AnalyticsBannerClick.create({
      session_id,
      banner_id,
      client_id,
      impression_id,
      click_type,
      destination_url,
      page_url,
      timestamp: new Date(),
    });

    res.status(201).json({
      success: true,
      click_id: click.id,
    });
  } catch (error) {
    console.error('Error tracking banner click:', error);
    res.status(500).json({
      success: false,
      message: 'Error al registrar click en banner',
    });
  }
};

/**
 * Registrar vista de noticia
 */
export const trackNewsView = async (req: Request, res: Response) => {
  try {
    const { session_id, news_id, page_url, time_on_page_ms, scroll_depth, read_completion } =
      req.body;

    if (!session_id || !news_id) {
      return res.status(400).json({
        success: false,
        message: 'session_id y news_id son requeridos',
      });
    }

    const view = await AnalyticsNewsView.create({
      session_id,
      news_id,
      page_url,
      time_on_page_ms,
      scroll_depth,
      read_completion,
      timestamp: new Date(),
    });

    res.status(201).json({
      success: true,
      view_id: view.id,
    });
  } catch (error) {
    console.error('Error tracking news view:', error);
    res.status(500).json({
      success: false,
      message: 'Error al registrar vista de noticia',
    });
  }
};

/**
 * Registrar click en noticia
 */
export const trackNewsClick = async (req: Request, res: Response) => {
  try {
    const { session_id, news_id, click_type = 'title', source_page } = req.body;

    if (!session_id || !news_id) {
      return res.status(400).json({
        success: false,
        message: 'session_id y news_id son requeridos',
      });
    }

    const click = await AnalyticsNewsClick.create({
      session_id,
      news_id,
      click_type,
      source_page,
      timestamp: new Date(),
    });

    res.status(201).json({
      success: true,
      click_id: click.id,
    });
  } catch (error) {
    console.error('Error tracking news click:', error);
    res.status(500).json({
      success: false,
      message: 'Error al registrar click en noticia',
    });
  }
};

/**
 * Registrar acción de cliente (web, redes sociales, etc.)
 */
export const trackClientAction = async (req: Request, res: Response) => {
  try {
    const { session_id, client_id, action_type, destination_url, source_page } = req.body;

    if (!session_id || !client_id || !action_type) {
      return res.status(400).json({
        success: false,
        message: 'session_id, client_id y action_type son requeridos',
      });
    }

    const action = await AnalyticsClientAction.create({
      session_id,
      client_id,
      action_type,
      destination_url,
      source_page,
      timestamp: new Date(),
    });

    res.status(201).json({
      success: true,
      action_id: action.id,
    });
  } catch (error) {
    console.error('Error tracking client action:', error);
    res.status(500).json({
      success: false,
      message: 'Error al registrar acción de cliente',
    });
  }
};

const ORIGENES_FICHA = ['revista', 'guia', 'noticias', 'busqueda', 'home', 'banner', 'vetas_ia', 'directo', 'otro'] as const;

/**
 * Registra que alguien llegó a la ficha de una empresa, y desde dónde (revista, guía, noticias, búsqueda,
 * home, directo...). Antes esto solo quedaba en las tablas viejas (CONTA_CLIENTES), que el panel de
 * anunciantes nuevo no lee.
 */
export const trackCompanyView = async (req: Request, res: Response) => {
  try {
    const { session_id, client_id, source, source_page } = req.body;

    if (!session_id || !client_id) {
      return res.status(400).json({
        success: false,
        message: 'session_id y client_id son requeridos',
      });
    }

    const origen = ORIGENES_FICHA.includes(source) ? source : 'otro';

    const vista = await AnalyticsCompanyView.create({
      session_id,
      client_id,
      source: origen,
      source_page,
      timestamp: new Date(),
    });

    res.status(201).json({
      success: true,
      view_id: vista.id,
    });
  } catch (error) {
    console.error('Error tracking company view:', error);
    res.status(500).json({
      success: false,
      message: 'Error al registrar la vista de la ficha',
    });
  }
};

/**
 * Endpoint para trackear múltiples eventos en batch
 */
export const trackBatch = async (req: Request, res: Response) => {
  try {
    const { events } = req.body;

    if (!Array.isArray(events) || events.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Se requiere un array de eventos',
      });
    }

    const results = {
      successful: 0,
      failed: 0,
      errors: [] as string[],
    };

    for (const event of events) {
      try {
        const { type, data } = event;

        switch (type) {
          case 'banner_impression':
            await AnalyticsBannerImpression.create(data);
            break;
          case 'banner_click':
            await AnalyticsBannerClick.create(data);
            break;
          case 'news_view':
            await AnalyticsNewsView.create(data);
            break;
          case 'news_click':
            await AnalyticsNewsClick.create(data);
            break;
          case 'client_action':
            await AnalyticsClientAction.create(data);
            break;
          case 'event':
            await AnalyticsEvent.create(data);
            break;
          default:
            throw new Error(`Tipo de evento desconocido: ${type}`);
        }
        results.successful++;
      } catch (err) {
        console.error('Error en un evento del batch de analytics:', err);
        results.failed++;
        results.errors.push(`No se pudo registrar un evento de tipo "${event?.type ?? 'desconocido'}"`);
      }
    }

    res.status(200).json({
      success: true,
      ...results,
    });
  } catch (error) {
    console.error('Error tracking batch:', error);
    res.status(500).json({
      success: false,
      message: 'Error al procesar eventos en batch',
    });
  }
};
