import { Sequelize } from 'sequelize';
import config from './config';

// Crear instancia de Sequelize
const sequelize = new Sequelize(
  config.database.name,
  config.database.user,
  config.database.password,
  {
    host: config.database.host,
    port: config.database.port,
    dialect: 'mysql',
    dialectOptions: { charset: config.database.charset },
    logging: config.server.env === 'development' ? console.log : false,
    pool: {
      // max:5 se quedaba corto con el tráfico actual (newsletter mandando de fondo + tracking de
      // analytics en cada vista + visitas reales): con el pool lleno, cualquier query nueva esperaba
      // hasta 30s (el acquire de abajo) antes de fallar — eso era la demora de ~30s que veíamos en
      // la home. Confirmado por los logs de Passenger: errores de ConnectionManager.getConnection
      // (sequelize-pool) justo en registrarAccion/noticias/guia/analytics, las rutas más frecuentes.
      // Subido de 15 a 25: con 15 todavía se veían picos de ~10s (el acquire de abajo) en ráfagas
      // normales (varias páginas pedidas casi a la vez, cada una con 2-3 queries en paralelo).
      max: 25,
      // min:0 + idle corto significaba que cualquier conexión sin uso por 10s se cerraba, y la
      // siguiente visita pagaba de nuevo el costo de abrir una conexión nueva a MySQL — en este
      // hosting, varios segundos. Con min:2 el pool mantiene 2 conexiones siempre calientes (el
      // idle timeout no las toca, generic-pool nunca baja de `min`), así que una visita normal
      // encuentra una conexión ya lista casi siempre.
      min: 2,
      // Bajado de 30s a 10s: si el pool se llegara a agotar de nuevo, mejor que falle rápido (10s)
      // a que cuelgue media página 30s esperando una conexión que capaz nunca se libera a tiempo.
      acquire: 10000,
      idle: 30000,
    },
    define: {
      timestamps: true,
      underscored: true,
    },
  }
);

// Función para testear la conexión
export const testConnection = async (): Promise<void> => {
  try {
    await sequelize.authenticate();
    console.log('✅ Conexión a la base de datos establecida correctamente');
  } catch (error) {
    console.error('❌ Error al conectar a la base de datos:', error);
    throw error;
  }
};

// Función para sincronizar modelos (usar con cuidado en producción)
export const syncDatabase = async (force = false): Promise<void> => {
  try {
    await sequelize.sync({ force });
    console.log(`✅ Base de datos sincronizada ${force ? '(force mode)' : ''}`);
  } catch (error) {
    console.error('❌ Error al sincronizar la base de datos:', error);
    throw error;
  }
};

export default sequelize;
