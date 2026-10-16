import { Request, Response } from 'express';
import sequelize from '../config/database';
import { estadoImagenes } from '../services/revistas.service';
import { clientIp } from '../utils/request';

/**
 * Verificar estado del servidor
 */
export const healthCheck = async (req: Request, res: Response) => {
  res.set('Cache-Control', 'no-store');
  res.status(200).json({
    success: true,
    message: 'Servidor funcionando correctamente',
    uptime: Math.round(process.uptime()),
    node: process.version,
    timestamp: new Date().toISOString(),
  });
};

/**
 * Verificar conexión a la base de datos
 */
export const databaseCheck = async (req: Request, res: Response) => {
  res.set('Cache-Control', 'no-store');
  const start = Date.now();
  try {
    await sequelize.authenticate();
    res.status(200).json({
      success: true,
      message: 'Conexión a la base de datos exitosa',
      latencyMs: Date.now() - start,
    });
  } catch (error) {
    // El detalle va al log; no se expone al cliente (puede incluir host/usuario)
    console.error('Health DB check falló:', error);
    res.status(503).json({
      success: false,
      message: 'Error al conectar con la base de datos',
    });
  }
};

/**
 * Verificar que las imágenes de las revistas se pueden optimizar (sharp instalado y cargando)
 */
export const imagenesCheck = async (req: Request, res: Response) => {
  res.set('Cache-Control', 'no-store');
  const estado = await estadoImagenes();
  res.status(estado.sharp === 'ok' ? 200 : 503).json({ success: estado.sharp === 'ok', ...estado });
};

/**
 * Muestra la IP que la API ve para quien consulta y de qué encabezado sale. Sirve para comprobar que, detrás de
 * Apache/Passenger, las estadísticas de las empresas guardan la IP real del visitante y no la del servidor.
 */
export const clienteCheck = (req: Request, res: Response) => {
  res.set('Cache-Control', 'no-store').json({
    ip: clientIp(req),
    origen: req.headers['x-forwarded-for'] ? 'x-forwarded-for' : req.headers['x-real-ip'] ? 'x-real-ip' : 'conexion',
    userAgent: String(req.headers['user-agent'] ?? '').slice(0, 120),
  });
};
