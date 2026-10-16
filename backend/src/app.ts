import express, { Application } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import config from './config/config';
import { errorHandler } from './middlewares/errorHandler';
import { notFoundHandler } from './middlewares/notFoundHandler';

// Importar rutas
import healthRoutes from './routes/health.routes';
import analyticsRoutes from './routes/analytics.routes';
import analyticsReportsRoutes from './routes/analytics-reports.routes';
import holaMundoRoutes from './routes/holamundo.routes';
import noticiasRoutes from './routes/noticias.routes';
import configRoutes from './routes/config.routes';
import feriasRoutes from './routes/ferias.routes';
import revistasRoutes from './routes/revistas.routes';
import empresasRoutes from './routes/empresas.routes';
import guiaRoutes from './routes/guia.routes';
import searchRoutes from './routes/search.routes';
import bannersRoutes from './routes/banners.routes';
import homeRoutes from './routes/home.routes';
import anunciantesRoutes from './routes/anunciantes.routes';
import contactoRoutes from './routes/contacto.routes';
import suscripcionRoutes from './routes/suscripcion.routes';
import newsletterRoutes from './routes/newsletter.routes';
import newsletterTrackingRoutes from './routes/newsletter-tracking.routes';
import suscripcionAdminRoutes from './routes/suscripcion-admin.routes';
import anunciarRoutes from './routes/anunciar.routes';
import usuarioAuthRoutes from './routes/usuario-auth.routes';
import adminPanelRoutes from './routes/admin-panel.routes';
import vetasIaRoutes from './routes/vetas-ia.routes';

class App {
  public app: Application;

  constructor() {
    this.app = express();
    this.config();
    this.routes();
    this.errorHandling();
  }

  private config(): void {
    this.app.disable('x-powered-by');

    // Middlewares
    this.app.use(cors({
      origin: config.cors.origin,
      credentials: true,
    }));
    this.app.use(express.json());
    this.app.use(express.urlencoded({ extended: true }));
    this.app.use(cookieParser());

    // Logging middleware (opcional)
    if (config.server.env === 'development') {
      this.app.use((req, res, next) => {
        console.log(`${req.method} ${req.path}`);
        next();
      });
    }
  }

  private routes(): void {
    // Ruta base
    this.app.get('/', (req, res) => {
      res.json({
        message: 'VETAS API Backend',
        version: '1.0.0',
        status: 'running',
      });
    });

    // Rutas de la aplicación
    this.app.use('/api/health', healthRoutes);
    this.app.use('/api/analytics', analyticsRoutes);
    this.app.use('/api/analytics/reports', analyticsReportsRoutes);
    this.app.use('/api/holamundo', holaMundoRoutes);
    this.app.use('/api/noticias', noticiasRoutes);
    this.app.use('/api/config', configRoutes);
    this.app.use('/api/ferias', feriasRoutes);
    this.app.use('/api/revistas', revistasRoutes);
    this.app.use('/api/empresas', empresasRoutes);
    this.app.use('/api/guia', guiaRoutes);
    this.app.use('/api/search', searchRoutes);
    this.app.use('/api/banners', bannersRoutes);
    this.app.use('/api/home', homeRoutes);
    this.app.use('/api/anunciantes', anunciantesRoutes);
    this.app.use('/api/contacto', contactoRoutes);
    this.app.use('/api/suscripcion', suscripcionRoutes);
    this.app.use('/api/admin/newsletter', newsletterRoutes);
    this.app.use('/api/newsletter', newsletterTrackingRoutes);
    this.app.use('/api/admin/suscripcion', suscripcionAdminRoutes);
    this.app.use('/api/admin/panel', adminPanelRoutes);
    this.app.use('/api/anunciar', anunciarRoutes);
    this.app.use('/api/auth', usuarioAuthRoutes);
    this.app.use('/api/vetas-ia', vetasIaRoutes);

    // Aquí irán las demás rutas
    // this.app.use('/api/empresas', empresaRoutes);
    // this.app.use('/api/noticias', noticiasRoutes);
    // this.app.use('/api/menu', menuRoutes);
  }

  private errorHandling(): void {
    // Manejar rutas no encontradas
    this.app.use(notFoundHandler);
    
    // Manejar errores
    this.app.use(errorHandler);
  }
}

export default new App().app;
