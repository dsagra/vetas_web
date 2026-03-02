-- ============================================
-- Agregar campo WEB a la tabla SUSCRIPTORES
-- ============================================

-- Agregar columna WEB como campo opcional
ALTER TABLE SUSCRIPTORES 
ADD COLUMN WEB VARCHAR(255) DEFAULT NULL COMMENT 'Sitio web del suscriptor (opcional)' 
AFTER NOMBRE;

-- Crear índice para el campo WEB
CREATE INDEX idx_web ON SUSCRIPTORES(WEB);
