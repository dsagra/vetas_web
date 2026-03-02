-- =====================================================
-- Sistema de Analytics VETAS
-- =====================================================
-- Este archivo crea todas las tablas necesarias para el
-- sistema de analytics completo que permite trackear:
-- - Sesiones de usuarios
-- - Impresiones y clicks de banners  
-- - Vistas y clicks de noticias
-- - Acciones de clientes (web, redes sociales, etc.)
-- =====================================================

-- Tabla de sesiones de usuarios
CREATE TABLE IF NOT EXISTS ANALYTICS_SESSIONS (
  session_id VARCHAR(64) PRIMARY KEY,
  user_id INT DEFAULT NULL,
  ip_address VARCHAR(45) NOT NULL,
  user_agent TEXT,
  referrer VARCHAR(500),
  landing_page VARCHAR(500),
  language VARCHAR(10) DEFAULT 'es',
  country_code VARCHAR(2),
  device_type ENUM('desktop', 'mobile', 'tablet', 'bot') DEFAULT 'desktop',
  browser VARCHAR(50),
  os VARCHAR(50),
  session_start DATETIME NOT NULL,
  session_end DATETIME,
  page_views INT DEFAULT 0,
  total_events INT DEFAULT 0,
  is_bot TINYINT(1) DEFAULT 0,
  
  INDEX idx_session_start (session_start),
  INDEX idx_ip_address (ip_address),
  INDEX idx_user_id (user_id),
  INDEX idx_is_bot (is_bot),
  INDEX idx_language (language)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabla de eventos genéricos
CREATE TABLE IF NOT EXISTS ANALYTICS_EVENTS (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  session_id VARCHAR(64) NOT NULL,
  event_type VARCHAR(50) NOT NULL,
  event_category VARCHAR(50),
  event_action VARCHAR(100),
  event_label VARCHAR(200),
  event_value INT,
  page_url VARCHAR(500),
  page_title VARCHAR(200),
  timestamp DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  metadata JSON,
  
  INDEX idx_session_id (session_id),
  INDEX idx_event_type (event_type),
  INDEX idx_timestamp (timestamp),
  INDEX idx_event_category (event_category),
  INDEX idx_combined (event_type, event_category, timestamp),
  
  FOREIGN KEY (session_id) REFERENCES ANALYTICS_SESSIONS(session_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabla de impresiones de banners
CREATE TABLE IF NOT EXISTS ANALYTICS_BANNER_IMPRESSIONS (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  session_id VARCHAR(64) NOT NULL,
  banner_id INT NOT NULL,
  client_id INT NOT NULL,
  position VARCHAR(50),
  page_url VARCHAR(500),
  timestamp DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  viewport_visible TINYINT(1) DEFAULT 1,
  time_visible_ms INT DEFAULT 0,
  
  INDEX idx_banner_id (banner_id),
  INDEX idx_client_id (client_id),
  INDEX idx_session_id (session_id),
  INDEX idx_timestamp (timestamp),
  INDEX idx_client_date (client_id, timestamp),
  
  FOREIGN KEY (session_id) REFERENCES ANALYTICS_SESSIONS(session_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabla de clicks en banners
CREATE TABLE IF NOT EXISTS ANALYTICS_BANNER_CLICKS (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  session_id VARCHAR(64) NOT NULL,
  banner_id INT NOT NULL,
  client_id INT NOT NULL,
  impression_id BIGINT,
  click_type ENUM('internal', 'external') DEFAULT 'internal',
  destination_url VARCHAR(500),
  page_url VARCHAR(500),
  timestamp DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  
  INDEX idx_banner_id (banner_id),
  INDEX idx_client_id (client_id),
  INDEX idx_session_id (session_id),
  INDEX idx_timestamp (timestamp),
  INDEX idx_impression_id (impression_id),
  INDEX idx_client_date (client_id, timestamp),
  
  FOREIGN KEY (session_id) REFERENCES ANALYTICS_SESSIONS(session_id) ON DELETE CASCADE,
  FOREIGN KEY (impression_id) REFERENCES ANALYTICS_BANNER_IMPRESSIONS(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabla de vistas de noticias
CREATE TABLE IF NOT EXISTS ANALYTICS_NEWS_VIEWS (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  session_id VARCHAR(64) NOT NULL,
  news_id INT NOT NULL,
  page_url VARCHAR(500),
  timestamp DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  time_on_page_ms INT DEFAULT 0,
  scroll_depth TINYINT DEFAULT 0,
  read_completion TINYINT DEFAULT 0,
  
  INDEX idx_news_id (news_id),
  INDEX idx_session_id (session_id),
  INDEX idx_timestamp (timestamp),
  INDEX idx_news_date (news_id, timestamp),
  
  FOREIGN KEY (session_id) REFERENCES ANALYTICS_SESSIONS(session_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabla de clicks en enlaces de noticias
CREATE TABLE IF NOT EXISTS ANALYTICS_NEWS_CLICKS (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  session_id VARCHAR(64) NOT NULL,
  news_id INT NOT NULL,
  click_type ENUM('title', 'image', 'read_more', 'share') DEFAULT 'title',
  source_page VARCHAR(500),
  timestamp DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  
  INDEX idx_news_id (news_id),
  INDEX idx_session_id (session_id),
  INDEX idx_timestamp (timestamp),
  INDEX idx_click_type (click_type),
  INDEX idx_news_date (news_id, timestamp),
  
  FOREIGN KEY (session_id) REFERENCES ANALYTICS_SESSIONS(session_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabla de acciones de clientes (web, redes sociales, etc.)
CREATE TABLE IF NOT EXISTS ANALYTICS_CLIENT_ACTIONS (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  session_id VARCHAR(64) NOT NULL,
  client_id INT NOT NULL,
  action_type ENUM('website', 'facebook', 'instagram', 'linkedin', 'twitter', 'youtube', 'email', 'phone', 'whatsapp', 'other') NOT NULL,
  destination_url VARCHAR(500),
  source_page VARCHAR(500),
  timestamp DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  
  INDEX idx_client_id (client_id),
  INDEX idx_session_id (session_id),
  INDEX idx_action_type (action_type),
  INDEX idx_timestamp (timestamp),
  INDEX idx_client_date (client_id, timestamp),
  INDEX idx_client_action (client_id, action_type, timestamp),
  
  FOREIGN KEY (session_id) REFERENCES ANALYTICS_SESSIONS(session_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabla resumen diario por cliente (para consultas rápidas)
CREATE TABLE IF NOT EXISTS ANALYTICS_CLIENT_DAILY_SUMMARY (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  client_id INT NOT NULL,
  date DATE NOT NULL,
  banner_impressions INT DEFAULT 0,
  banner_clicks INT DEFAULT 0,
  profile_views INT DEFAULT 0,
  website_clicks INT DEFAULT 0,
  social_clicks INT DEFAULT 0,
  total_interactions INT DEFAULT 0,
  unique_visitors INT DEFAULT 0,
  
  UNIQUE KEY unique_client_date (client_id, date),
  INDEX idx_client_id (client_id),
  INDEX idx_date (date),
  INDEX idx_client_date (client_id, date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tabla resumen diario por noticia (para consultas rápidas)
CREATE TABLE IF NOT EXISTS ANALYTICS_NEWS_DAILY_SUMMARY (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  news_id INT NOT NULL,
  date DATE NOT NULL,
  total_views INT DEFAULT 0,
  total_clicks INT DEFAULT 0,
  unique_viewers INT DEFAULT 0,
  avg_time_on_page_ms INT DEFAULT 0,
  avg_scroll_depth TINYINT DEFAULT 0,
  
  UNIQUE KEY unique_news_date (news_id, date),
  INDEX idx_news_id (news_id),
  INDEX idx_date (date),
  INDEX idx_news_date (news_id, date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Vista para estadísticas de banner por cliente
CREATE OR REPLACE VIEW ANALYTICS_BANNER_STATS_VIEW AS
SELECT 
  b.CLIENTE as client_id,
  b.ID as banner_id,
  b.EMPRESA as client_name,
  DATE(bi.timestamp) as date,
  COUNT(DISTINCT bi.id) as impressions,
  COUNT(DISTINCT bc.id) as clicks,
  COUNT(DISTINCT bi.session_id) as unique_visitors,
  ROUND((COUNT(DISTINCT bc.id) / NULLIF(COUNT(DISTINCT bi.id), 0)) * 100, 2) as ctr_percentage
FROM BANNERS b
LEFT JOIN ANALYTICS_BANNER_IMPRESSIONS bi ON b.ID = bi.banner_id
LEFT JOIN ANALYTICS_BANNER_CLICKS bc ON b.ID = bc.banner_id AND DATE(bi.timestamp) = DATE(bc.timestamp)
GROUP BY b.CLIENTE, b.ID, b.EMPRESA, DATE(bi.timestamp);

-- Vista para estadísticas de noticias
CREATE OR REPLACE VIEW ANALYTICS_NEWS_STATS_VIEW AS
SELECT 
  n.ID as news_id,
  DATE(nv.timestamp) as date,
  COUNT(DISTINCT nv.id) as total_views,
  COUNT(DISTINCT nc.id) as total_clicks,
  COUNT(DISTINCT nv.session_id) as unique_viewers,
  AVG(nv.time_on_page_ms) as avg_time_on_page_ms,
  AVG(nv.scroll_depth) as avg_scroll_depth
FROM NOTAS n
LEFT JOIN ANALYTICS_NEWS_VIEWS nv ON n.ID = nv.news_id
LEFT JOIN ANALYTICS_NEWS_CLICKS nc ON n.ID = nc.news_id AND DATE(nv.timestamp) = DATE(nc.timestamp)
GROUP BY n.ID, DATE(nv.timestamp);

-- Procedimiento almacenado para actualizar resumen diario de clientes
DELIMITER //

CREATE PROCEDURE update_client_daily_summary(IN target_date DATE)
BEGIN
  INSERT INTO ANALYTICS_CLIENT_DAILY_SUMMARY 
    (client_id, date, banner_impressions, banner_clicks, profile_views, 
     website_clicks, social_clicks, total_interactions, unique_visitors)
  SELECT 
    client_id,
    target_date,
    COALESCE(SUM(CASE WHEN event_source = 'impression' THEN 1 ELSE 0 END), 0) as banner_impressions,
    COALESCE(SUM(CASE WHEN event_source = 'banner_click' THEN 1 ELSE 0 END), 0) as banner_clicks,
    COALESCE(SUM(CASE WHEN event_source = 'profile_view' THEN 1 ELSE 0 END), 0) as profile_views,
    COALESCE(SUM(CASE WHEN event_source = 'website' THEN 1 ELSE 0 END), 0) as website_clicks,
    COALESCE(SUM(CASE WHEN event_source IN ('facebook', 'instagram', 'linkedin', 'twitter') THEN 1 ELSE 0 END), 0) as social_clicks,
    COUNT(*) as total_interactions,
    COUNT(DISTINCT session_id) as unique_visitors
  FROM (
    SELECT client_id, session_id, 'impression' as event_source 
    FROM ANALYTICS_BANNER_IMPRESSIONS 
    WHERE DATE(timestamp) = target_date
    
    UNION ALL
    
    SELECT client_id, session_id, 'banner_click' 
    FROM ANALYTICS_BANNER_CLICKS 
    WHERE DATE(timestamp) = target_date
    
    UNION ALL
    
    SELECT client_id, session_id, action_type 
    FROM ANALYTICS_CLIENT_ACTIONS 
    WHERE DATE(timestamp) = target_date
  ) as all_events
  GROUP BY client_id
  ON DUPLICATE KEY UPDATE
    banner_impressions = VALUES(banner_impressions),
    banner_clicks = VALUES(banner_clicks),
    profile_views = VALUES(profile_views),
    website_clicks = VALUES(website_clicks),
    social_clicks = VALUES(social_clicks),
    total_interactions = VALUES(total_interactions),
    unique_visitors = VALUES(unique_visitors);
END //

-- Procedimiento almacenado para actualizar resumen diario de noticias
CREATE PROCEDURE update_news_daily_summary(IN target_date DATE)
BEGIN
  INSERT INTO ANALYTICS_NEWS_DAILY_SUMMARY 
    (news_id, date, total_views, total_clicks, unique_viewers, 
     avg_time_on_page_ms, avg_scroll_depth)
  SELECT 
    nv.news_id,
    target_date,
    COUNT(DISTINCT nv.id) as total_views,
    COUNT(DISTINCT nc.id) as total_clicks,
    COUNT(DISTINCT nv.session_id) as unique_viewers,
    AVG(nv.time_on_page_ms) as avg_time_on_page_ms,
    AVG(nv.scroll_depth) as avg_scroll_depth
  FROM ANALYTICS_NEWS_VIEWS nv
  LEFT JOIN ANALYTICS_NEWS_CLICKS nc ON nv.news_id = nc.news_id 
    AND DATE(nv.timestamp) = DATE(nc.timestamp)
  WHERE DATE(nv.timestamp) = target_date
  GROUP BY nv.news_id
  ON DUPLICATE KEY UPDATE
    total_views = VALUES(total_views),
    total_clicks = VALUES(total_clicks),
    unique_viewers = VALUES(unique_viewers),
    avg_time_on_page_ms = VALUES(avg_time_on_page_ms),
    avg_scroll_depth = VALUES(avg_scroll_depth);
END //

DELIMITER ;

-- =====================================================
-- Instrucciones de instalación:
-- =====================================================
-- 1. Ejecutar este script en la base de datos vetas_VETAS2:
--    mysql -u vetas_user -p vetas_VETAS2 < sql/create_analytics_tables.sql
--
-- 2. Verificar que las tablas se crearon:
--    SHOW TABLES LIKE 'ANALYTICS_%';
--
-- 3. Para actualizar resúmenes diarios automáticamente,
--    configurar un cron job que ejecute:
--    CALL update_client_daily_summary(CURDATE());
--    CALL update_news_daily_summary(CURDATE());
-- =====================================================
