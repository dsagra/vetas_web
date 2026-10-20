import dotenv from 'dotenv';

dotenv.config();

interface Config {
  server: {
    env: string;
    port: number;
  };
  database: {
    host: string;
    port: number;
    name: string;
    user: string;
    password: string;
    charset: string;
  };
  media: {
    baseUrl: string;
    /** Carpeta local con las fotos/catálogos de clientes (public_html/clientes). Sin esto, "Mis productos"
     *  no puede guardar archivos: solo lee lo que ya existe, no puede subir nada nuevo. */
    clientesDir: string | null;
    /** Carpeta local con las fotos de noticias (public_html/notas). Sin esto, "Mis noticias" no puede
     *  guardar la foto de portada de una noticia nueva. */
    notasDir: string | null;
    /** Carpeta local con los banners (public_html/banners). Sin esto, "Mis banners" no puede subir banners nuevos. */
    bannersDir: string | null;
  };
  /** Carpeta local con las revistas (public_html/revista); si no se define, se leen por HTTP */
  revistas: {
    dir: string | null;
  };
  cacheDir: string;
  /** Clave secreta de reCAPTCHA v2 (formulario de contacto de las empresas). Nunca va en el código. */
  recaptchaSecret: string | null;
  /** Clave para /api/analytics/reports (datos por cliente): sin esto, esas rutas quedan cerradas. */
  adminApiKey: string | null;
  /** Firma los tokens de sesión del panel de anunciantes (/api/anunciantes). Sin esto, el login queda cerrado. */
  jwtSecret: string | null;
  /** Client ID de Google OAuth (consola de Google Cloud) — para "Ingresar con Google" de los visitantes
   *  del sitio (/api/auth). No es secreto (va también en el frontend), pero el backend lo necesita para
   *  verificar que el token que le llega fue emitido para ESTA app y no para otra. */
  googleClientId: string | null;
  /** SMTP para mandar mails directo (formulario de contacto de las empresas). Sin host, no se manda: la
   *  consulta queda igual guardada en EMAILSCLI con ENVIO='n' para que la tome el proceso viejo. */
  smtp: {
    host: string | null;
    port: number;
    secure: boolean;
    user: string | null;
    password: string | null;
    from: string | null;
  };
  cors: {
    origin: string;
  };
  /** Copia de control del newsletter diario: cada vez que se genera contenido nuevo (una vez por día, por
   *  idioma), se manda también acá, para poder revisar cómo está llegando sin esperar a ser suscriptor. */
  newsletter: {
    controlEmail: string | null;
  };
  /** VETAS IA (asistente de proyectos). Sin `apiKey` el asistente funciona en modo degradado (chips y búsqueda
   *  por palabra clave, sin llamar a ningún modelo). La key nunca se expone al frontend. */
  ai: {
    provider: string;
    /** Endpoint compatible con OpenAI (por defecto Groq). */
    baseUrl: string;
    apiKey: string | null;
    /** Modelo para extraer datos del texto libre. Configurable: no se hardcodea en el código. */
    model: string;
    /** Tope de consultas al modelo por día (entre todos los visitantes). Al alcanzarlo, VETAS IA queda no disponible hasta el día siguiente. */
    dailyMaxRequests: number;
    maxMessageChars: number;
    maxTurnsPerProject: number;
    maxOutputTokens: number;
    /** Días que se conservan los mensajes de las conversaciones (IA_MESSAGES). */
    retentionDays: number;
  };
}

const config: Config = {
  server: {
    env: process.env.NODE_ENV || 'development',
    port: parseInt(process.env.PORT || '3000', 10),
  },
  database: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    name: process.env.DB_NAME || 'vetas_VETAS2',
    user: process.env.DB_USER || 'vetas_user',
    password: process.env.DB_PASSWORD || '',
    charset: process.env.DB_CHARSET || 'utf8mb4',
  },
  media: {
    baseUrl: process.env.MEDIA_BASE_URL || 'https://www.vetas.com',
    clientesDir: process.env.CLIENTES_DIR || null,
    notasDir: process.env.NOTAS_DIR || null,
    bannersDir: process.env.BANNERS_DIR || null,
  },
  revistas: {
    dir: process.env.REVISTAS_DIR || null,
  },
  cacheDir: process.env.CACHE_DIR || `${process.cwd()}/cache`,
  recaptchaSecret: process.env.RECAPTCHA_SECRET || null,
  adminApiKey: process.env.ADMIN_API_KEY || null,
  jwtSecret: process.env.JWT_SECRET || null,
  googleClientId: process.env.GOOGLE_CLIENT_ID || null,
  smtp: {
    host: process.env.SMTP_HOST || null,
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || null,
    password: process.env.SMTP_PASSWORD || null,
    from: process.env.SMTP_FROM || null,
  },
  cors: {
    origin: process.env.CORS_ORIGIN || '*',
  },
  newsletter: {
    controlEmail: process.env.NEWSLETTER_CONTROL_EMAIL || 'dsagra@gmail.com',
  },
  ai: {
    provider: process.env.AI_PROVIDER || 'groq',
    baseUrl: (process.env.AI_BASE_URL || 'https://api.groq.com/openai/v1').replace(/\/$/, ''),
    apiKey: process.env.AI_API_KEY || process.env.GROQ_API_KEY || null,
    model: process.env.AI_MODEL || 'openai/gpt-oss-120b',
    dailyMaxRequests: parseInt(process.env.AI_DAILY_MAX_REQUESTS || '3000', 10),
    maxMessageChars: parseInt(process.env.AI_MAX_MESSAGE_CHARS || '500', 10),
    maxTurnsPerProject: parseInt(process.env.AI_MAX_TURNS || '12', 10),
    maxOutputTokens: parseInt(process.env.AI_MAX_OUTPUT_TOKENS || '2500', 10),
    retentionDays: parseInt(process.env.AI_RETENTION_DAYS || '90', 10),
  },
};

export default config;
