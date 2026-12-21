import { Request, Response, NextFunction } from 'express';
import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import { verificarLogin, establecerPassword, cambiarPasswordPropia, firmarSesion } from '../services/anunciantes-auth.service';
import { COOKIE_SESION } from '../middlewares/anuncianteAuth';
import { COOKIE_ADMIN } from '../middlewares/adminSesion';
import { sesionAdminVigente } from '../services/admin-auth.service';
import { successResponse, errorResponse } from '../utils/response.utils';
import { urlHttp, invalidarPerfilCache, activoEnUltimaEdicion } from '../services/empresas.service';
import { guardarLogo, pareceImagen, ClientesDirNoConfigurado } from '../utils/mediaFs';

const COOKIE_OPTS = {
  httpOnly: true,
  secure: true,
  sameSite: 'lax' as const,
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 días, igual que la duración del token
  path: '/',
};

/** Las estadísticas del panel (resumen, banners, orígenes, serie, historial) las ve solo un administrador
 *  (entrando como el cliente desde /vetas-admin): el cliente no las ve. Se corta acá y no solo en la pantalla,
 *  porque ocultar el menú no impide que alguien pida la API directo. */
export const soloAdministrador = async (req: Request, res: Response, next: NextFunction) => {
  const admin = await sesionAdminVigente(req.cookies?.[COOKIE_ADMIN]).catch(() => null);
  if (!admin) return res.status(403).json(errorResponse('Las estadísticas solo las ve el administrador'));
  next();
};

/** POST /api/anunciantes/login { email, password } */
export const login = async (req: Request, res: Response) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json(errorResponse('Faltan email o contraseña'));
  }

  const sesion = await verificarLogin(email, password);
  if (!sesion) {
    return res.status(401).json(errorResponse('Email o contraseña incorrectos'));
  }

  res.cookie(COOKIE_SESION, firmarSesion(sesion), COOKIE_OPTS);
  res.json(successResponse(sesion));
};

/** POST /api/anunciantes/logout */
export const logout = (_req: Request, res: Response) => {
  res.clearCookie(COOKIE_SESION, { ...COOKIE_OPTS, maxAge: undefined });
  res.json(successResponse(null));
};

/** GET /api/anunciantes/me — requiere sesión (requireAnunciante ya validó y adjuntó req.anunciante).
 *  El nombre de la empresa se vuelve a leer de la base (no el que quedó guardado en el JWT hace hasta
 *  7 días): si el anunciante lo cambió desde "Mis datos" hoy, tiene que verse actualizado ya, no recién
 *  quando vuelva a iniciar sesión. */
export const me = async (req: Request, res: Response) => {
  try {
    const client_id = req.anunciante!.id;
    const [fila] = await sequelize.query<{ EMPRESA: string | null; ACTIVO: number | null; ACTIVO_REVISTA: number | null; ACTIVO_GUIA: number | null }>(
      'SELECT EMPRESA, ACTIVO, ACTIVO_REVISTA, ACTIVO_GUIA FROM USUARIOS WHERE ID = :client_id',
      { replacements: { client_id }, type: QueryTypes.SELECT }
    );
    // "activo": está en la última guía o revista publicada (ver activoEnUltimaEdicion). Se muestra en el
    // panel para que el anunciante note bien si su ficha dejó de estar vigente.
    const activo = fila ? await activoEnUltimaEdicion(fila) : true;
    // impersonando: hay una sesión de admin viva además de la de anunciante → el panel muestra el aviso
    // "estás como administrador" con el botón de volver.
    const impersonando = !!(await sesionAdminVigente(req.cookies?.[COOKIE_ADMIN]).catch(() => null));
    res.json(successResponse({ id: client_id, empresa: fila?.EMPRESA?.trim() || req.anunciante!.empresa, activo, impersonando }));
  } catch (error) {
    console.error('Error en /api/anunciantes/me:', error);
    res.json(successResponse({ ...req.anunciante, activo: true }));
  }
};

const rangoFechas = (req: Request) => {
  const { start_date, end_date } = req.query;
  const hayRango = !!(start_date && end_date);
  return {
    where: hayRango ? 'AND timestamp BETWEEN :start_date AND :end_date' : '',
    // Mismo rango, pero contra CONTA_CLIENTES (FECHA es DATE, no DATETIME): se usa para traer el sistema
    // viejo en /resumen, ver el comentario ahí abajo.
    whereViejo: hayRango ? 'AND FECHA BETWEEN DATE(:start_date) AND DATE(:end_date)' : '',
    params: hayRango ? { start_date, end_date } : {},
  };
};

/** GET /api/anunciantes/resumen — totales del cliente autenticado (mismas métricas que el admin ve por
 *  /api/analytics/reports/client/:id/summary, pero el id sale de la sesión, no del pedido).
 *
 *  Igual que /historial y /serie-diaria: "últimos 7/30/90 días" solo miraba ANALYTICS_* (el sistema nuevo),
 *  así que para un cliente que ya tenía estadísticas de antes de esta migración, cualquier período que cayera
 *  parcial o totalmente antes de que el sistema nuevo empezara a registrarlo se veía con números
 *  artificialmente bajos — no porque no hubiera actividad, sino porque esos días viven en CONTA_CLIENTES,
 *  no acá. Se suma esa parte vieja (acotada al mismo rango de fechas elegido, y solo hasta el corte por
 *  cliente y métrica para no duplicar lo que las dos tablas ya escriben en paralelo hoy) en las 4 métricas
 *  que tienen equivalente directo — mismo criterio y mismas limitaciones que /historial: "visitantes
 *  únicos", "clics a WhatsApp" y el resto de "redes" (más allá de Facebook) no existían como concepto en
 *  el sistema viejo, así que quedan tal cual (solo el período nuevo). */
export const resumen = async (req: Request, res: Response) => {
  try {
    const client_id = req.anunciante!.id;
    const { where: dateFilter, whereViejo, params: dateParams } = rangoFechas(req);
    const params = { client_id, ...dateParams };

    const [fila] = await sequelize.query(
      `SELECT
        (
          (SELECT COALESCE(SUM(VISITAS), 0) FROM CONTA_CLIENTES WHERE ID_CLIENTE = :client_id ${whereViejo}
            AND FECHA < COALESCE((SELECT MIN(DATE(timestamp)) FROM ANALYTICS_COMPANY_VIEWS WHERE client_id = :client_id), '9999-12-31'))
          + (SELECT COUNT(*) FROM ANALYTICS_COMPANY_VIEWS WHERE client_id = :client_id ${dateFilter})
        ) as total_ficha_views,
        (SELECT COUNT(DISTINCT session_id) FROM ANALYTICS_COMPANY_VIEWS WHERE client_id = :client_id ${dateFilter}) as ficha_visitantes_unicos,
        (
          (SELECT COALESCE(SUM(BANNERS_EXPO), 0) FROM CONTA_CLIENTES WHERE ID_CLIENTE = :client_id ${whereViejo}
            AND FECHA < COALESCE((SELECT MIN(DATE(timestamp)) FROM ANALYTICS_BANNER_IMPRESSIONS WHERE client_id = :client_id), '9999-12-31'))
          + (SELECT COUNT(*) FROM ANALYTICS_BANNER_IMPRESSIONS WHERE client_id = :client_id ${dateFilter})
        ) as total_banner_impressions,
        (
          (SELECT COALESCE(SUM(BANNERS_CLICKS), 0) FROM CONTA_CLIENTES WHERE ID_CLIENTE = :client_id ${whereViejo}
            AND FECHA < COALESCE((SELECT MIN(DATE(timestamp)) FROM ANALYTICS_BANNER_CLICKS WHERE client_id = :client_id), '9999-12-31'))
          + (SELECT COUNT(*) FROM ANALYTICS_BANNER_CLICKS WHERE client_id = :client_id ${dateFilter})
        ) as total_banner_clicks,
        (
          (SELECT COALESCE(SUM(WEB), 0) FROM CONTA_CLIENTES WHERE ID_CLIENTE = :client_id ${whereViejo}
            AND FECHA < COALESCE((SELECT MIN(DATE(timestamp)) FROM ANALYTICS_CLIENT_ACTIONS WHERE client_id = :client_id AND action_type = 'website'), '9999-12-31'))
          + (SELECT COUNT(*) FROM ANALYTICS_CLIENT_ACTIONS WHERE client_id = :client_id ${dateFilter} AND action_type = 'website')
        ) as total_website_clicks,
        (SELECT COUNT(*) FROM ANALYTICS_CLIENT_ACTIONS WHERE client_id = :client_id ${dateFilter} AND action_type = 'whatsapp') as total_whatsapp_clicks,
        (SELECT COUNT(*) FROM ANALYTICS_CLIENT_ACTIONS WHERE client_id = :client_id ${dateFilter} AND action_type IN ('email', 'phone', 'other')) as total_contact_clicks,
        (
          (SELECT COALESCE(SUM(FACEBOOK), 0) FROM CONTA_CLIENTES WHERE ID_CLIENTE = :client_id ${whereViejo}
            AND FECHA < COALESCE((SELECT MIN(DATE(timestamp)) FROM ANALYTICS_CLIENT_ACTIONS WHERE client_id = :client_id AND action_type IN ('facebook', 'instagram', 'linkedin', 'twitter', 'youtube', 'tiktok')), '9999-12-31'))
          + (SELECT COUNT(*) FROM ANALYTICS_CLIENT_ACTIONS WHERE client_id = :client_id ${dateFilter} AND action_type IN ('facebook', 'instagram', 'linkedin', 'twitter', 'youtube', 'tiktok'))
        ) as total_social_clicks,
        (SELECT COUNT(DISTINCT session_id) FROM ANALYTICS_BANNER_IMPRESSIONS WHERE client_id = :client_id ${dateFilter}) as unique_visitors`,
      { replacements: params, type: QueryTypes.SELECT }
    );

    res.json(successResponse(fila));
  } catch (error) {
    console.error('Error en /api/anunciantes/resumen:', error);
    res.status(500).json(errorResponse('No se pudo obtener el resumen'));
  }
};

/** GET /api/anunciantes/origenes — desde dónde llegan a la ficha (revista, guía, noticias, búsqueda...). */
export const origenes = async (req: Request, res: Response) => {
  try {
    const client_id = req.anunciante!.id;
    const { where: dateFilter, params: dateParams } = rangoFechas(req);

    const stats = await sequelize.query(
      `SELECT source, COUNT(*) as vistas
       FROM ANALYTICS_COMPANY_VIEWS
       WHERE client_id = :client_id ${dateFilter}
       GROUP BY source
       ORDER BY vistas DESC`,
      { replacements: { client_id, ...dateParams }, type: QueryTypes.SELECT }
    );

    res.json(successResponse(stats));
  } catch (error) {
    console.error('Error en /api/anunciantes/origenes:', error);
    res.status(500).json(errorResponse('No se pudieron obtener los orígenes'));
  }
};

/** GET /api/anunciantes/banners — estadísticas por banner del cliente autenticado. */
export const banners = async (req: Request, res: Response) => {
  try {
    const client_id = req.anunciante!.id;
    const { where: dateFilter, params: dateParams } = rangoFechas(req);
    const whereClause = `WHERE bi.client_id = :client_id ${dateFilter.replace('timestamp', 'bi.timestamp')}`;

    const stats = await sequelize.query(
      `SELECT
        bi.banner_id,
        COUNT(DISTINCT bi.id) as impressions,
        COUNT(DISTINCT bc.id) as clicks,
        COUNT(DISTINCT bi.session_id) as unique_visitors,
        ROUND((COUNT(DISTINCT bc.id) / NULLIF(COUNT(DISTINCT bi.id), 0)) * 100, 2) as ctr_percentage
      FROM ANALYTICS_BANNER_IMPRESSIONS bi
      LEFT JOIN ANALYTICS_BANNER_CLICKS bc ON bi.banner_id = bc.banner_id
        AND DATE(bi.timestamp) = DATE(bc.timestamp) AND bi.session_id = bc.session_id
      ${whereClause}
      GROUP BY bi.banner_id
      ORDER BY impressions DESC`,
      { replacements: { client_id, ...dateParams }, type: QueryTypes.SELECT }
    );

    res.json(successResponse(stats));
  } catch (error) {
    console.error('Error en /api/anunciantes/banners:', error);
    res.status(500).json(errorResponse('No se pudieron obtener las estadísticas de banners'));
  }
};

/** GET /api/anunciantes/serie-diaria?dias=30 — vistas de ficha y clics por día, para el gráfico de
 *  tendencia. Rellena los días sin datos con 0 para que el gráfico no quede con huecos.
 *
 *  Para los días anteriores a que el sistema nuevo (ANALYTICS_*) empezara a registrar a ESTE cliente, se
 *  usa el sistema viejo (CONTA_CLIENTES) en su lugar — mismo criterio de "corte por cliente" que
 *  /historial (ver ahí el porqué). Si no se hiciera esto, un anunciante que ya tenía años de estadísticas
 *  vería el gráfico "arrancar de cero" justo el día que se lanzó este panel, como si recién ese día
 *  hubiera empezado a tener visitas — para el anunciante tiene que ser transparente que cambió el sistema
 *  de medición, no que cambió su ficha. "Clics" viejos = WEB + FACEBOOK (lo más parecido a "sitio + redes"
 *  de antes de que existiera el tracking de WhatsApp u otras redes por separado). */
export const serieDiaria = async (req: Request, res: Response) => {
  try {
    const client_id = req.anunciante!.id;
    const dias = Math.min(Math.max(parseInt(String(req.query.dias ?? '30'), 10) || 30, 1), 90);

    const [vistasPorDia, clicksPorDia, cortesFila, viejoPorDia] = await Promise.all([
      sequelize.query<{ fecha: string; vistas: number }>(
        `SELECT DATE(timestamp) as fecha, COUNT(*) as vistas
         FROM ANALYTICS_COMPANY_VIEWS
         WHERE client_id = :client_id AND timestamp >= DATE_SUB(CURDATE(), INTERVAL :dias DAY)
         GROUP BY DATE(timestamp)`,
        { replacements: { client_id, dias }, type: QueryTypes.SELECT }
      ),
      sequelize.query<{ fecha: string; clics: number }>(
        `SELECT DATE(timestamp) as fecha, COUNT(*) as clics
         FROM ANALYTICS_CLIENT_ACTIONS
         WHERE client_id = :client_id AND timestamp >= DATE_SUB(CURDATE(), INTERVAL :dias DAY)
         GROUP BY DATE(timestamp)`,
        { replacements: { client_id, dias }, type: QueryTypes.SELECT }
      ),
      sequelize.query<{ corte_vistas: string | null; corte_clics: string | null }>(
        `SELECT
          (SELECT MIN(DATE(timestamp)) FROM ANALYTICS_COMPANY_VIEWS WHERE client_id = :client_id) as corte_vistas,
          (SELECT MIN(DATE(timestamp)) FROM ANALYTICS_CLIENT_ACTIONS WHERE client_id = :client_id) as corte_clics`,
        { replacements: { client_id }, type: QueryTypes.SELECT }
      ),
      sequelize.query<{ fecha: string; vistas: number; clics: number }>(
        `SELECT FECHA as fecha, VISITAS as vistas, (WEB + FACEBOOK) as clics
         FROM CONTA_CLIENTES
         WHERE ID_CLIENTE = :client_id AND FECHA >= DATE_SUB(CURDATE(), INTERVAL :dias DAY)`,
        { replacements: { client_id, dias }, type: QueryTypes.SELECT }
      ),
    ]);

    const vistasPorFecha = new Map(vistasPorDia.map((f) => [String(f.fecha), f.vistas]));
    const clicksPorFecha = new Map(clicksPorDia.map((f) => [String(f.fecha), f.clics]));
    const viejoPorFecha = new Map(viejoPorDia.map((f) => [String(f.fecha), f]));
    const [cortes] = cortesFila;
    const corteVistas = cortes?.corte_vistas != null ? String(cortes.corte_vistas) : null;
    const corteClics = cortes?.corte_clics != null ? String(cortes.corte_clics) : null;

    // Se arma la serie completa acá (no en SQL): así el gráfico siempre tiene los `dias` días seguidos,
    // aunque algún día no haya tenido ni una vista.
    const serie = [];
    for (let i = dias - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const fecha = d.toISOString().slice(0, 10);
      const viejo = viejoPorFecha.get(fecha);
      const esViejoVistas = corteVistas === null || fecha < corteVistas;
      const esViejoClics = corteClics === null || fecha < corteClics;
      serie.push({
        fecha,
        vistas: esViejoVistas ? viejo?.vistas ?? 0 : vistasPorFecha.get(fecha) ?? 0,
        clics: esViejoClics ? viejo?.clics ?? 0 : clicksPorFecha.get(fecha) ?? 0,
      });
    }

    res.json(successResponse(serie));
  } catch (error) {
    console.error('Error en /api/anunciantes/serie-diaria:', error);
    res.status(500).json(errorResponse('No se pudo obtener la serie diaria'));
  }
};

/** GET /api/anunciantes/historial — totales de toda la vida del cliente, sumando el sistema viejo
 *  (CONTA_CLIENTES, un contador por día, el mismo que usaba empresa.cgi/contador.cgi — ver
 *  empresas-conteo.service.ts, que sigue escribiendo ahí en paralelo) con el nuevo (ANALYTICS_*, con
 *  granularidad de evento y sesión, en pie desde esta migración).
 *
 *  Solo se combinan las 4 métricas que tienen equivalente directo en ambos sistemas (vistas, impresiones
 *  de banner, clics de banner, clics al sitio). "Visitantes únicos", "clics a WhatsApp" y "clics a redes"
 *  son conceptos que no existían en el sistema viejo — no se puede reconstruir un historial honesto para
 *  esos, así que quedan fuera de este cuadro (siguen viéndose, pero solo con el período nuevo, en /resumen).
 *
 *  Para no duplicar lo que las dos tablas ya escriben en paralelo hoy: para cada métrica se toma la fecha
 *  del primer registro nuevo *de este cliente puntual* como corte — todo lo de CONTA_CLIENTES antes de esa
 *  fecha se sigue contando (nunca se escribió en la tabla nueva), y de ahí en adelante se cuenta solo la
 *  tabla nueva. Se calcula por cliente y por métrica (no una fecha global fija) porque el arranque de cada
 *  tabla nueva no fue necesariamente el mismo día para todos los clientes ni para las 4 métricas. */
export const historialTotal = async (req: Request, res: Response) => {
  try {
    const client_id = req.anunciante!.id;
    const [fila] = await sequelize.query(
      `SELECT
        (
          (SELECT COALESCE(SUM(VISITAS), 0) FROM CONTA_CLIENTES WHERE ID_CLIENTE = :client_id
            AND FECHA < COALESCE((SELECT MIN(DATE(timestamp)) FROM ANALYTICS_COMPANY_VIEWS WHERE client_id = :client_id), '9999-12-31'))
          + (SELECT COUNT(*) FROM ANALYTICS_COMPANY_VIEWS WHERE client_id = :client_id)
        ) as vistas,
        (
          (SELECT COALESCE(SUM(BANNERS_EXPO), 0) FROM CONTA_CLIENTES WHERE ID_CLIENTE = :client_id
            AND FECHA < COALESCE((SELECT MIN(DATE(timestamp)) FROM ANALYTICS_BANNER_IMPRESSIONS WHERE client_id = :client_id), '9999-12-31'))
          + (SELECT COUNT(*) FROM ANALYTICS_BANNER_IMPRESSIONS WHERE client_id = :client_id)
        ) as impresiones_banner,
        (
          (SELECT COALESCE(SUM(BANNERS_CLICKS), 0) FROM CONTA_CLIENTES WHERE ID_CLIENTE = :client_id
            AND FECHA < COALESCE((SELECT MIN(DATE(timestamp)) FROM ANALYTICS_BANNER_CLICKS WHERE client_id = :client_id), '9999-12-31'))
          + (SELECT COUNT(*) FROM ANALYTICS_BANNER_CLICKS WHERE client_id = :client_id)
        ) as clicks_banner,
        (
          (SELECT COALESCE(SUM(WEB), 0) FROM CONTA_CLIENTES WHERE ID_CLIENTE = :client_id
            AND FECHA < COALESCE((SELECT MIN(DATE(timestamp)) FROM ANALYTICS_CLIENT_ACTIONS WHERE client_id = :client_id AND action_type = 'website'), '9999-12-31'))
          + (SELECT COUNT(*) FROM ANALYTICS_CLIENT_ACTIONS WHERE client_id = :client_id AND action_type = 'website')
        ) as clicks_web`,
      { replacements: { client_id }, type: QueryTypes.SELECT }
    );
    res.json(successResponse(fila));
  } catch (error) {
    console.error('Error en /api/anunciantes/historial:', error);
    res.status(500).json(errorResponse('No se pudo obtener el historial'));
  }
};

/** Columnas de USUARIOS que el anunciante puede editar desde "Mis datos", con su longitud máxima. Es la
 *  única fuente de verdad de qué se puede tocar: nunca se arma la columna del UPDATE a partir del body,
 *  siempre a partir de estas claves. Fotos, productos, videos y catálogos no entran acá todavía (son
 *  archivos, no texto: queda para una siguiente etapa). */
const LIMITES_PERFIL: Record<string, number> = {
  EMPRESA: 150,
  EMAIL: 50,
  DIRE: 200,
  CIUDAD: 100,
  CPOSTAL: 20,
  PROV: 100,
  PAIS: 100,
  TEL: 50,
  SITE: 200,
  WHATSAPP: 30,
  FACEBOOK: 150,
  INSTAGRAM: 150,
  LINKEDIN: 150,
  TIKTOK: 150,
  YOUTUBE: 150,
  TWITTER: 150,
  DESCRIPT: 4000,
  DESCRIPT_2: 4000,
  DESCRIPT_EN: 4000,
  DESCRIPT_BR: 4000,
};

// USUARIOS.EMAIL es a la vez el usuario de login (ver anunciantes-auth.service.ts) y, según confirmó el
// dueño del producto, la dirección a la que le llegan al anunciante los mensajes del formulario "Enviar un
// mensaje" de su ficha (los procesa un proceso externo a este repo que lee EMAILSCLI). Por eso, al editarlo
// desde el panel hace falta validar formato y unicidad (dos anunciantes no pueden compartir el mismo EMAIL:
// el login busca por LOWER(EMAIL) sin más criterio de desempate).
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** GET /api/anunciantes/perfil — los datos editables de la ficha del cliente autenticado. */
export const obtenerPerfilEditable = async (req: Request, res: Response) => {
  try {
    const client_id = req.anunciante!.id;
    const columnas = Object.keys(LIMITES_PERFIL).join(', ');
    const [fila] = await sequelize.query(`SELECT ${columnas} FROM USUARIOS WHERE ID = :client_id`, {
      replacements: { client_id },
      type: QueryTypes.SELECT,
    });
    if (!fila) return res.status(404).json(errorResponse('No se encontró tu Página Web Dinámica'));
    res.json(successResponse(fila));
  } catch (error) {
    console.error('Error en GET /api/anunciantes/perfil:', error);
    res.status(500).json(errorResponse('No se pudo obtener tu perfil'));
  }
};

/** POST /api/anunciantes/perfil — actualiza los datos editables. Solo toca las columnas de LIMITES_PERFIL
 *  y solo la fila del cliente autenticado (client_id sale siempre de la sesión). */
export const actualizarPerfil = async (req: Request, res: Response) => {
  try {
    const client_id = req.anunciante!.id;
    const body = req.body ?? {};

    if (typeof body.EMPRESA !== 'string' || body.EMPRESA.trim() === '') {
      return res.status(400).json(errorResponse('El nombre de la empresa es obligatorio'));
    }

    const campos: Record<string, string> = {};
    for (const campo of Object.keys(LIMITES_PERFIL)) {
      if (body[campo] === undefined) continue;
      if (typeof body[campo] !== 'string') {
        return res.status(400).json(errorResponse(`El campo ${campo} no es válido`));
      }
      campos[campo] = body[campo].trim().slice(0, LIMITES_PERFIL[campo]);
    }

    if (campos.SITE && !urlHttp(campos.SITE)) {
      return res.status(400).json(errorResponse('La web no parece una dirección válida'));
    }

    if (campos.EMAIL !== undefined) {
      if (!EMAIL_REGEX.test(campos.EMAIL)) {
        return res.status(400).json(errorResponse('El email no es válido'));
      }
      campos.EMAIL = campos.EMAIL.toLowerCase();
      const [otroConEseEmail] = await sequelize.query<{ ID: number }>(
        'SELECT ID FROM USUARIOS WHERE LOWER(EMAIL) = :email AND ID <> :client_id LIMIT 1',
        { replacements: { email: campos.EMAIL, client_id }, type: QueryTypes.SELECT }
      );
      if (otroConEseEmail) {
        return res.status(400).json(errorResponse('Ese email ya está en uso por otra cuenta'));
      }
    }

    const columnas = Object.keys(campos);
    if (columnas.length === 0) {
      return res.status(400).json(errorResponse('No se envió ningún dato para actualizar'));
    }

    // Las columnas vienen únicamente de LIMITES_PERFIL (whitelist fija arriba), nunca del body: no hay
    // forma de inyectar un nombre de columna acá aunque el body venga manipulado.
    const set = columnas.map((c) => `${c} = :${c}`).join(', ');
    await sequelize.query(`UPDATE USUARIOS SET ${set} WHERE ID = :client_id`, {
      replacements: { ...campos, client_id },
      type: QueryTypes.UPDATE,
    });

    invalidarPerfilCache(client_id);
    res.json(successResponse(null, 'Datos actualizados'));
  } catch (error) {
    console.error('Error en POST /api/anunciantes/perfil:', error);
    res.status(500).json(errorResponse('No se pudieron guardar los cambios'));
  }
};

/** POST /api/anunciantes/logo (multipart, campo "logo") — reemplaza el logo de la empresa. No hay
 *  columna con el nombre de archivo del logo (a diferencia de FOTOS.ARCHIVO en productos): siempre vive
 *  en clientes/logos/{id}.jpg, así que no hace falta tocar la base, solo guardar el archivo. */
export const subirLogo = async (req: Request, res: Response) => {
  const buf = req.file?.buffer;
  if (!buf) return res.status(400).json(errorResponse('Falta el archivo del logo'));
  if (!pareceImagen(buf)) return res.status(400).json(errorResponse('El archivo no parece una imagen válida (JPG, PNG o WEBP)'));

  try {
    const client_id = req.anunciante!.id;
    await guardarLogo(client_id, buf);
    invalidarPerfilCache(client_id);
    res.json(successResponse(null, 'Logo actualizado'));
  } catch (error) {
    if (error instanceof ClientesDirNoConfigurado) return res.status(503).json(errorResponse(error.message));
    console.error('Error en POST /api/anunciantes/logo:', error);
    res.status(500).json(errorResponse('No se pudo guardar el logo'));
  }
};

/** POST /api/anunciantes/:id/password { password } — solo admin (requireAdminKey). Así se "da de alta"
 *  o se resetea el acceso de un cliente: no hay autoregistro ni recuperación por mail todavía. */
export const asignarPassword = async (req: Request, res: Response) => {
  const clienteId = parseInt(req.params.id, 10);
  const { password } = req.body ?? {};
  if (!Number.isInteger(clienteId) || clienteId <= 0) {
    return res.status(400).json(errorResponse('Id de cliente inválido'));
  }
  if (typeof password !== 'string') {
    return res.status(400).json(errorResponse('Falta la contraseña'));
  }

  try {
    const ok = await establecerPassword(clienteId, password);
    if (!ok) return res.status(404).json(errorResponse('No existe un cliente con ese id'));
    res.json(successResponse(null, 'Contraseña asignada'));
  } catch (error) {
    res.status(400).json(errorResponse(error instanceof Error ? error.message : 'No se pudo asignar la contraseña'));
  }
};

// Intentos fallidos al cambiar la contraseña, por cliente (en memoria): 5 fallos / 15 min.
const fallosPassword = new Map<number, { n: number; hasta: number }>();

/** POST /api/anunciantes/password { actual, nueva } — el cliente cambia su propia contraseña. */
export const cambiarPassword = async (req: Request, res: Response) => {
  const id = req.anunciante!.id;
  const { actual, nueva } = req.body ?? {};
  if (typeof actual !== 'string' || typeof nueva !== 'string' || !actual || !nueva) {
    return res.status(400).json(errorResponse('Completá la contraseña actual y la nueva'));
  }
  if (await sesionAdminVigente(req.cookies?.[COOKIE_ADMIN]).catch(() => null)) {
    return res.status(403).json(errorResponse('Estás entrando como administrador: la contraseña la cambia el cliente desde su cuenta, o la regenerás desde el panel de administración.'));
  }
  const previo = fallosPassword.get(id);
  if (previo && previo.hasta > Date.now() && previo.n >= 5) {
    return res.status(429).json(errorResponse('Demasiados intentos. Probá de nuevo en unos minutos.'));
  }
  try {
    const r = await cambiarPasswordPropia(id, actual, nueva);
    if (r === 'incorrecta') {
      const v = previo && previo.hasta > Date.now() ? previo : { n: 0, hasta: Date.now() + 15 * 60_000 };
      fallosPassword.set(id, { n: v.n + 1, hasta: v.hasta });
      return res.status(400).json(errorResponse('La contraseña actual no es correcta'));
    }
    fallosPassword.delete(id);
    res.json(successResponse(null, 'Contraseña cambiada'));
  } catch (error) {
    res.status(400).json(errorResponse(error instanceof Error ? error.message : 'No se pudo cambiar la contraseña'));
  }
};
