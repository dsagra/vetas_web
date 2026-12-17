/**
 * Panel del administrador general: estadísticas globales del sitio, listado de anunciantes y alta/edición
 * de noticias propias de VETAS (ID_CLIENTE = 0, a diferencia de las gacetillas que cargan los anunciantes,
 * ver anunciante-noticias.service.ts). Todo es solo lectura salvo las noticias.
 */
import { paisDeIp, etiquetaPais } from '../utils/pais';
import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import config from '../config/config';
import { clearCache } from '../utils/cache';
import { guardarFotoNoticia, borrarFotoNoticia, pareceImagen } from '../utils/mediaFs';
import { sanearHtmlNoticia, htmlVacio } from '../utils/htmlNoticia';
import { invalidarPerfilCache } from './empresas.service';
import { obtenerConfig } from './config.service';

const limpio = (v: unknown): string => String(v ?? '').trim();

/** Una métrica que falla (p.ej. una tabla de analytics que todavía no existe en este entorno) no tira
 *  todo el tablero: queda en 0 y se loguea. */
const seguro = async <T>(etiqueta: string, fallback: T, fn: () => Promise<T>): Promise<T> => {
  try {
    return await fn();
  } catch (error) {
    console.error(`[admin-panel] ${etiqueta}:`, error instanceof Error ? error.message : error);
    return fallback;
  }
};

const uno = async (sql: string, replacements: Record<string, unknown> = {}): Promise<number> => {
  const [fila] = await sequelize.query<{ n: number | string | null }>(sql, { replacements, type: QueryTypes.SELECT });
  return Number(fila?.n ?? 0);
};

export interface EstadisticasGenerales {
  dias: number;
  anunciantes: { total: number; activos: number; conPanel: number };
  periodo: {
    sesiones: number;
    paginasVistas: number;
    visitasFichas: number;
    impresionesBanner: number;
    clicsBanner: number;
    clicsAFichas: number;
    vistasNoticias: number;
  };
  suscriptores: { total: number; activos: number; nuevosEnPeriodo: number };
  noticias: { total: number; propias: number; enPeriodo: number };
  serie: { fecha: string; sesiones: number; visitasFichas: number }[];
  topAnunciantes: { id: number; empresa: string; visitas: number; clics: number }[];
  topNoticias: { id: number; titulo: string; vistas: number }[];
}

/** Mismo criterio de "anunciante activo" que el sitio público (ver activoEnUltimaEdicion en
 *  empresas.service.ts): flag ACTIVO, o en la revista o la guía vigentes. COALESCE: nunca da NULL, así
 *  se puede negar y seleccionar como columna. */
const anuncianteActivoSql = async (): Promise<string> => {
  const { revista, guia } = await obtenerConfig();
  return `COALESCE(ACTIVO = 1 OR ACTIVO_REVISTA = ${Number(revista ?? -1)} OR ACTIVO_GUIA = ${Number(guia ?? -1)}, 0)`;
};

export const estadisticasGenerales = async (dias: number): Promise<EstadisticasGenerales> => {
  const desde = new Date(Date.now() - dias * 86_400_000).toISOString().slice(0, 19).replace('T', ' ');
  const p = { desde };

  const [anunciantes, periodo, suscriptores, noticias, serie, topAnunciantes, topNoticias] = await Promise.all([
    seguro('anunciantes', { total: 0, activos: 0, conPanel: 0 }, async () => ({
      total: await uno('SELECT COUNT(*) AS n FROM USUARIOS'),
      activos: await uno(`SELECT COUNT(*) AS n FROM USUARIOS WHERE ${await anuncianteActivoSql()}`),
      conPanel: await uno('SELECT COUNT(*) AS n FROM USUARIOS WHERE PASSWORD_HASH IS NOT NULL'),
    })),
    seguro('periodo', null, async () => {
      const [sesiones, paginasVistas, visitasFichas, impresionesBanner, clicsBanner, clicsAFichas, vistasNoticias] = await Promise.all([
        uno('SELECT COUNT(*) AS n FROM ANALYTICS_SESSIONS WHERE is_bot = 0 AND session_start >= :desde', p),
        uno('SELECT COALESCE(SUM(page_views),0) AS n FROM ANALYTICS_SESSIONS WHERE is_bot = 0 AND session_start >= :desde', p),
        uno('SELECT COUNT(*) AS n FROM ANALYTICS_COMPANY_VIEWS WHERE timestamp >= :desde', p),
        uno('SELECT COUNT(*) AS n FROM ANALYTICS_BANNER_IMPRESSIONS WHERE timestamp >= :desde', p),
        uno('SELECT COUNT(*) AS n FROM ANALYTICS_BANNER_CLICKS WHERE timestamp >= :desde', p),
        uno('SELECT COUNT(*) AS n FROM ANALYTICS_CLIENT_ACTIONS WHERE timestamp >= :desde', p),
        uno('SELECT COUNT(*) AS n FROM ANALYTICS_NEWS_VIEWS WHERE timestamp >= :desde', p),
      ]);
      return { sesiones, paginasVistas, visitasFichas, impresionesBanner, clicsBanner, clicsAFichas, vistasNoticias };
    }),
    seguro('suscriptores', { total: 0, activos: 0, nuevosEnPeriodo: 0 }, async () => ({
      total: await uno('SELECT COUNT(*) AS n FROM SUSCRIPTORES'),
      activos: await uno('SELECT COUNT(*) AS n FROM SUSCRIPTORES WHERE ACTIVO = 1'),
      nuevosEnPeriodo: await uno('SELECT COUNT(*) AS n FROM SUSCRIPTORES WHERE FECHA >= :desde', p),
    })),
    seguro('noticias', { total: 0, propias: 0, enPeriodo: 0 }, async () => ({
      total: await uno('SELECT COUNT(*) AS n FROM NOTAS'),
      propias: await uno('SELECT COUNT(*) AS n FROM NOTAS WHERE ID_CLIENTE IS NULL OR ID_CLIENTE = 0'),
      enPeriodo: await uno('SELECT COUNT(*) AS n FROM NOTAS WHERE FECHANOT >= DATE(:desde)', p),
    })),
    seguro('serie', [], async () => {
      const [ses, fic] = await Promise.all([
        sequelize.query<{ f: string; n: number }>(
          `SELECT DATE_FORMAT(session_start, '%Y-%m-%d') AS f, COUNT(*) AS n FROM ANALYTICS_SESSIONS
           WHERE is_bot = 0 AND session_start >= :desde GROUP BY f`,
          { replacements: p, type: QueryTypes.SELECT }
        ),
        sequelize.query<{ f: string; n: number }>(
          `SELECT DATE_FORMAT(timestamp, '%Y-%m-%d') AS f, COUNT(*) AS n FROM ANALYTICS_COMPANY_VIEWS
           WHERE timestamp >= :desde GROUP BY f`,
          { replacements: p, type: QueryTypes.SELECT }
        ),
      ]);
      const mapSes = new Map(ses.map((r) => [r.f, Number(r.n)]));
      const mapFic = new Map(fic.map((r) => [r.f, Number(r.n)]));
      // Se rellenan los días sin datos con 0: así el gráfico es continuo y no "salta" huecos.
      return Array.from({ length: dias + 1 }, (_, i) => {
        const fecha = new Date(Date.now() - (dias - i) * 86_400_000).toISOString().slice(0, 10);
        return { fecha, sesiones: mapSes.get(fecha) ?? 0, visitasFichas: mapFic.get(fecha) ?? 0 };
      });
    }),
    seguro('top anunciantes', [], async () => {
      const filas = await sequelize.query<{ id: number; empresa: string | null; visitas: number; clics: number }>(
        // Visitas = sistema nuevo + histórico viejo (CONTA_CLIENTES) de los días anteriores a que el sistema
        // nuevo registrara a esa empresa. Es el mismo criterio que usa el panel del propio anunciante
        // (/api/anunciantes/resumen), para que las dos pantallas muestren el mismo número.
        `SELECT v.client_id AS id, U.EMPRESA AS empresa, v.visitas,
                (SELECT COUNT(*) FROM ANALYTICS_CLIENT_ACTIONS a WHERE a.client_id = v.client_id AND a.timestamp >= :desde) AS clics
         FROM (SELECT client_id, SUM(n) AS visitas FROM (
                 SELECT client_id, COUNT(*) AS n FROM ANALYTICS_COMPANY_VIEWS WHERE timestamp >= :desde GROUP BY client_id
                 UNION ALL
                 SELECT cc.ID_CLIENTE AS client_id, COALESCE(SUM(cc.VISITAS), 0) AS n
                 FROM CONTA_CLIENTES cc
                 LEFT JOIN (SELECT client_id, MIN(DATE(timestamp)) AS primero FROM ANALYTICS_COMPANY_VIEWS GROUP BY client_id) f
                        ON f.client_id = cc.ID_CLIENTE
                 WHERE cc.FECHA >= DATE(:desde) AND cc.FECHA < COALESCE(f.primero, '9999-12-31')
                 GROUP BY cc.ID_CLIENTE
               ) t GROUP BY client_id ORDER BY visitas DESC LIMIT 10) v
         LEFT JOIN USUARIOS U ON U.ID = v.client_id
         ORDER BY v.visitas DESC`,
        { replacements: p, type: QueryTypes.SELECT }
      );
      return filas.map((f) => ({ id: f.id, empresa: limpio(f.empresa) || `#${f.id}`, visitas: Number(f.visitas), clics: Number(f.clics) }));
    }),
    seguro('top noticias', [], async () => {
      const filas = await sequelize.query<{ id: number; titulo: string | null; vistas: number }>(
        `SELECT v.news_id AS id, N.TITULO AS titulo, v.vistas
         FROM (SELECT news_id, COUNT(*) AS vistas FROM ANALYTICS_NEWS_VIEWS WHERE timestamp >= :desde
               GROUP BY news_id ORDER BY vistas DESC LIMIT 10) v
         LEFT JOIN NOTAS N ON N.ID = v.news_id
         ORDER BY v.vistas DESC`,
        { replacements: p, type: QueryTypes.SELECT }
      );
      return filas.map((f) => ({ id: f.id, titulo: limpio(f.titulo) || `#${f.id}`, vistas: Number(f.vistas) }));
    }),
  ]);

  return {
    dias,
    anunciantes,
    periodo: periodo ?? { sesiones: 0, paginasVistas: 0, visitasFichas: 0, impresionesBanner: 0, clicsBanner: 0, clicsAFichas: 0, vistasNoticias: 0 },
    suscriptores,
    noticias,
    serie,
    topAnunciantes,
    topNoticias,
  };
};

// ---------------------------------------------------------------------------
// Anunciantes
// ---------------------------------------------------------------------------

export interface AnuncianteResumen {
  id: number;
  empresa: string;
  email: string;
  pais: string;
  activo: boolean;
  tienePanel: boolean;
}

export const listarAnunciantes = async (
  q: string,
  soloActivos: boolean,
  limit: number,
  offset: number
): Promise<{ items: AnuncianteResumen[]; total: number }> => {
  const termino = limpio(q).slice(0, 80);
  const activo = await anuncianteActivoSql();
  const condiciones: string[] = [];
  if (termino) condiciones.push('(EMPRESA LIKE :q OR EMAIL LIKE :q OR ID = :id)');
  if (soloActivos) condiciones.push(activo);
  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
  const replacements = { q: `%${termino}%`, id: parseInt(termino, 10) || -1, limit, offset };
  const [filas, total] = await Promise.all([
    sequelize.query<{ ID: number; EMPRESA: string | null; EMAIL: string | null; PAIS: string | null; ES_ACTIVO: number; TIENE_PANEL: number }>(
      `SELECT ID, EMPRESA, EMAIL, PAIS, ${activo} AS ES_ACTIVO, (PASSWORD_HASH IS NOT NULL) AS TIENE_PANEL
       FROM USUARIOS ${where} ORDER BY EMPRESA ASC LIMIT :limit OFFSET :offset`,
      { replacements, type: QueryTypes.SELECT }
    ),
    uno(`SELECT COUNT(*) AS n FROM USUARIOS ${where}`, replacements),
  ]);
  return {
    total,
    items: filas.map((f) => ({
      id: f.ID,
      empresa: limpio(f.EMPRESA) || `#${f.ID}`,
      email: limpio(f.EMAIL),
      pais: limpio(f.PAIS),
      activo: Number(f.ES_ACTIVO) === 1,
      tienePanel: !!f.TIENE_PANEL,
    })),
  };
};

/** Datos mínimos para firmar la sesión de anunciante al "entrar como" un cliente. null si no existe. */
export const anunciantePorId = async (id: number): Promise<{ id: number; empresa: string } | null> => {
  const [fila] = await sequelize.query<{ ID: number; EMPRESA: string | null }>('SELECT ID, EMPRESA FROM USUARIOS WHERE ID = :id', {
    replacements: { id },
    type: QueryTypes.SELECT,
  });
  return fila ? { id: fila.ID, empresa: limpio(fila.EMPRESA) } : null;
};

// ---------------------------------------------------------------------------
// Noticias (cualquiera; las propias de VETAS se crean con ID_CLIENTE = 0)
// ---------------------------------------------------------------------------

export class NoticiaInexistente extends Error {}
export class ValidacionAdmin extends Error {}

export interface NoticiaAdmin {
  id: number;
  titulo: string;
  copete: string;
  cuerpo: string;
  tituloEn: string;
  copeteEn: string;
  cuerpoEn: string;
  tituloBr: string;
  copeteBr: string;
  cuerpoBr: string;
  fecha: string | null;
  clienteId: number;
  empresa: string;
  enHome: boolean;
  imagen: string;
}

interface FilaNotaAdmin {
  ID: number;
  TITULO: string | null;
  COPETE: string | null;
  NOTA: string | null;
  TITULO_EN: string | null;
  COPETE_EN: string | null;
  NOTA_EN: string | null;
  TITULO_BR: string | null;
  COPETE_BR: string | null;
  NOTA_BR: string | null;
  FECHA_NOTA: string | null;
  ID_CLIENTE: number | null;
  HOMEPAGE: number | null;
  EMPRESA: string | null;
}

const COLS_NOTA = `N.ID, N.TITULO, N.COPETE, N.NOTA, N.TITULO_EN, N.COPETE_EN, N.NOTA_EN, N.TITULO_BR, N.COPETE_BR, N.NOTA_BR,
  DATE_FORMAT(N.FECHANOT, '%Y-%m-%d') AS FECHA_NOTA, N.ID_CLIENTE, N.HOMEPAGE, U.EMPRESA`;

/** Tope por cuerpo (HTML incluido): entra en una columna TEXT de MySQL (65.535 bytes). */
const MAX_CUERPO = 60_000;

/** Sanea el HTML que llega del editor. No se trunca (cortaría etiquetas por la mitad): si se pasa, se rechaza. */
const cuerpoSaneado = async (valor: string | undefined): Promise<string> => {
  const v = await sanearHtmlNoticia(limpio(valor));
  if (htmlVacio(v)) return '';
  if (Buffer.byteLength(v) > MAX_CUERPO) throw new ValidacionAdmin('El texto de la noticia es demasiado largo');
  return v;
};

const aNoticiaAdmin = async (f: FilaNotaAdmin): Promise<NoticiaAdmin> => ({
  id: f.ID,
  titulo: limpio(f.TITULO),
  copete: limpio(f.COPETE),
  cuerpo: await sanearHtmlNoticia(limpio(f.NOTA)),
  tituloEn: limpio(f.TITULO_EN),
  copeteEn: limpio(f.COPETE_EN),
  cuerpoEn: await sanearHtmlNoticia(limpio(f.NOTA_EN)),
  tituloBr: limpio(f.TITULO_BR),
  copeteBr: limpio(f.COPETE_BR),
  cuerpoBr: await sanearHtmlNoticia(limpio(f.NOTA_BR)),
  fecha: f.FECHA_NOTA && f.FECHA_NOTA !== '0000-00-00' ? f.FECHA_NOTA : null,
  clienteId: f.ID_CLIENTE ?? 0,
  empresa: limpio(f.EMPRESA),
  // HOMEPAGE sigue la convención invertida del sitio: 0 = se muestra en la home.
  enHome: !f.HOMEPAGE,
  imagen: `${config.media.baseUrl}/notas/fotos/${f.ID}_1.jpg`,
});

export const listarNoticiasAdmin = async (
  q: string,
  soloPropias: boolean,
  limit: number,
  offset: number
): Promise<{ items: NoticiaAdmin[]; total: number }> => {
  const condiciones: string[] = [];
  const termino = limpio(q).slice(0, 80);
  if (termino) condiciones.push('(N.TITULO LIKE :q OR U.EMPRESA LIKE :q)');
  if (soloPropias) condiciones.push('(N.ID_CLIENTE IS NULL OR N.ID_CLIENTE = 0)');
  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
  const replacements = { q: `%${termino}%`, limit, offset };
  const [filas, total] = await Promise.all([
    sequelize.query<FilaNotaAdmin>(
      `SELECT ${COLS_NOTA} FROM NOTAS N LEFT JOIN USUARIOS U ON U.ID = N.ID_CLIENTE ${where}
       ORDER BY N.FECHANOT DESC, N.ID DESC LIMIT :limit OFFSET :offset`,
      { replacements, type: QueryTypes.SELECT }
    ),
    uno(`SELECT COUNT(*) AS n FROM NOTAS N LEFT JOIN USUARIOS U ON U.ID = N.ID_CLIENTE ${where}`, replacements),
  ]);
  return { items: await Promise.all(filas.map(aNoticiaAdmin)), total };
};

export interface DatosNoticiaAdmin {
  titulo?: string;
  copete?: string;
  cuerpo?: string;
  tituloEn?: string;
  copeteEn?: string;
  cuerpoEn?: string;
  tituloBr?: string;
  copeteBr?: string;
  cuerpoBr?: string;
  enHome?: boolean;
}

const refrescarCaches = (clienteId: number) => {
  clearCache(); // listas, detalle y relacionadas de noticias comparten el mismo almacén en memoria
  if (clienteId) invalidarPerfilCache(clienteId);
};

export const crearNoticiaAdmin = async (datos: DatosNoticiaAdmin, imagenBuf: Buffer): Promise<number> => {
  if (!pareceImagen(imagenBuf)) throw new ValidacionAdmin('El archivo de la foto no parece una imagen válida (JPG, PNG o WEBP)');
  const titulo = limpio(datos.titulo).slice(0, 200);
  if (!titulo) throw new ValidacionAdmin('El título es obligatorio');
  const cuerpo = await cuerpoSaneado(datos.cuerpo);
  if (!cuerpo) throw new ValidacionAdmin('El texto de la noticia es obligatorio');

  const replacements = {
    titulo,
    copete: limpio(datos.copete).slice(0, 500),
    nota: cuerpo,
    tituloEn: limpio(datos.tituloEn).slice(0, 200),
    copeteEn: limpio(datos.copeteEn).slice(0, 500),
    notaEn: await cuerpoSaneado(datos.cuerpoEn),
    tituloBr: limpio(datos.tituloBr).slice(0, 200),
    copeteBr: limpio(datos.copeteBr).slice(0, 500),
    notaBr: await cuerpoSaneado(datos.cuerpoBr),
    homepage: datos.enHome === false ? 1 : 0,
  };

  const [id] = (await sequelize.query(
    `INSERT INTO NOTAS
       (TITULO, COPETE, NOTA, TITULO_EN, COPETE_EN, NOTA_EN, TITULO_BR, COPETE_BR, NOTA_BR,
        FECHA, FECHANOT, ID_CLIENTE, HOMEPAGE, FOTO, IDIOMA)
     VALUES
       (:titulo, :copete, :nota, :tituloEn, :copeteEn, :notaEn, :tituloBr, :copeteBr, :notaBr,
        CURDATE(), CURDATE(), 0, :homepage, 1, 'ES')`,
    { replacements, type: QueryTypes.INSERT }
  )) as [number, number];

  // Misma regla que las noticias de anunciantes: sin foto no queda publicada (se mostraría rota).
  try {
    await guardarFotoNoticia(id, imagenBuf);
  } catch (error) {
    await sequelize.query('DELETE FROM NOTAS WHERE ID = :id', { replacements: { id }, type: QueryTypes.DELETE }).catch(() => {});
    throw error;
  }
  refrescarCaches(0);
  return id;
};

const clienteDeNota = async (id: number): Promise<number> => {
  const [fila] = await sequelize.query<{ ID_CLIENTE: number | null }>('SELECT ID_CLIENTE FROM NOTAS WHERE ID = :id', {
    replacements: { id },
    type: QueryTypes.SELECT,
  });
  if (!fila) throw new NoticiaInexistente();
  return fila.ID_CLIENTE ?? 0;
};

export const actualizarNoticiaAdmin = async (id: number, datos: DatosNoticiaAdmin, imagenBuf: Buffer | null): Promise<void> => {
  const clienteId = await clienteDeNota(id);
  if (imagenBuf && !pareceImagen(imagenBuf)) throw new ValidacionAdmin('El archivo de la foto no parece una imagen válida (JPG, PNG o WEBP)');

  const set: string[] = [];
  const campos: Record<string, unknown> = { id };
  const texto = (col: string, key: string, valor: string | undefined, max: number, obligatorio = false) => {
    if (valor === undefined) return;
    const v = limpio(valor).slice(0, max);
    if (obligatorio && !v) throw new ValidacionAdmin(col === 'TITULO' ? 'El título es obligatorio' : 'El texto de la noticia es obligatorio');
    set.push(`${col} = :${key}`);
    campos[key] = v;
  };
  const html = async (col: string, key: string, valor: string | undefined, obligatorio = false) => {
    if (valor === undefined) return;
    const v = await cuerpoSaneado(valor);
    if (obligatorio && !v) throw new ValidacionAdmin('El texto de la noticia es obligatorio');
    set.push(`${col} = :${key}`);
    campos[key] = v;
  };

  texto('TITULO', 'titulo', datos.titulo, 200, true);
  texto('COPETE', 'copete', datos.copete, 500);
  await html('NOTA', 'nota', datos.cuerpo, true);
  texto('TITULO_EN', 'tituloEn', datos.tituloEn, 200);
  texto('COPETE_EN', 'copeteEn', datos.copeteEn, 500);
  await html('NOTA_EN', 'notaEn', datos.cuerpoEn);
  texto('TITULO_BR', 'tituloBr', datos.tituloBr, 200);
  texto('COPETE_BR', 'copeteBr', datos.copeteBr, 500);
  await html('NOTA_BR', 'notaBr', datos.cuerpoBr);
  if (datos.enHome !== undefined) {
    set.push('HOMEPAGE = :homepage');
    campos.homepage = datos.enHome ? 0 : 1;
  }

  if (imagenBuf) await guardarFotoNoticia(id, imagenBuf);
  if (set.length > 0) {
    await sequelize.query(`UPDATE NOTAS SET ${set.join(', ')} WHERE ID = :id`, { replacements: campos, type: QueryTypes.UPDATE });
  }
  refrescarCaches(clienteId);
};

export const eliminarNoticiaAdmin = async (id: number): Promise<void> => {
  const clienteId = await clienteDeNota(id);
  await sequelize.query('DELETE FROM NOTAS WHERE ID = :id', { replacements: { id }, type: QueryTypes.DELETE });
  borrarFotoNoticia(id);
  refrescarCaches(clienteId);
};

// ---------------------------------------------------------------------------
// Accesos: qué cuentas de SITIO_USUARIOS (login con Google) pueden entrar al panel
// ---------------------------------------------------------------------------

export interface UsuarioAcceso {
  id: number;
  email: string;
  nombre: string;
  esAdmin: boolean;
  /** Se le dio acceso por email pero todavía nunca entró con Google al sitio. */
  pendiente: boolean;
  ultimoLogin: string | null;
}

export const listarAccesos = async (q: string, soloAdmins: boolean, limit: number, offset: number): Promise<{ items: UsuarioAcceso[]; total: number }> => {
  const condiciones: string[] = [];
  const termino = limpio(q).slice(0, 80);
  if (termino) condiciones.push('(EMAIL LIKE :q OR NOMBRE LIKE :q)');
  if (soloAdmins) condiciones.push('ES_ADMIN = 1');
  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
  const replacements = { q: `%${termino}%`, limit, offset };
  const [filas, total] = await Promise.all([
    sequelize.query<{ ID: number; EMAIL: string; NOMBRE: string | null; ES_ADMIN: number; GOOGLE_ID: string; ULTIMO: string | null }>(
      `SELECT ID, EMAIL, NOMBRE, ES_ADMIN, GOOGLE_ID, DATE_FORMAT(ULTIMO_LOGIN, '%Y-%m-%d %H:%i') AS ULTIMO
       FROM SITIO_USUARIOS ${where} ORDER BY ES_ADMIN DESC, ULTIMO_LOGIN DESC LIMIT :limit OFFSET :offset`,
      { replacements, type: QueryTypes.SELECT }
    ),
    uno(`SELECT COUNT(*) AS n FROM SITIO_USUARIOS ${where}`, replacements),
  ]);
  return {
    total,
    items: filas.map((f) => ({
      id: f.ID,
      email: f.EMAIL,
      nombre: limpio(f.NOMBRE),
      esAdmin: f.ES_ADMIN === 1,
      pendiente: f.GOOGLE_ID.startsWith('pendiente:'),
      ultimoLogin: f.ULTIMO,
    })),
  };
};

export const cambiarAcceso = async (id: number, admin: boolean): Promise<boolean> => {
  const [, filas] = await sequelize.query('UPDATE SITIO_USUARIOS SET ES_ADMIN = :admin WHERE ID = :id', {
    replacements: { id, admin: admin ? 1 : 0 },
    type: QueryTypes.UPDATE,
  });
  return filas > 0;
};

/** Da acceso a un email. Si ya tiene cuenta, la marca; si nunca entró al sitio, crea la fila con un
 *  GOOGLE_ID provisorio ('pendiente:<md5 del email>') que su primer login con Google adopta (ver
 *  usuario-auth.service.ts). */
export const darAccesoPorEmail = async (emailCrudo: string): Promise<{ id: number; creado: boolean }> => {
  const email = limpio(emailCrudo).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) throw new ValidacionAdmin('Ingresá un email válido');

  const [existente] = await sequelize.query<{ ID: number }>('SELECT ID FROM SITIO_USUARIOS WHERE LOWER(EMAIL) = :email ORDER BY ID LIMIT 1', {
    replacements: { email },
    type: QueryTypes.SELECT,
  });
  if (existente) {
    await cambiarAcceso(existente.ID, true);
    return { id: existente.ID, creado: false };
  }
  const [id] = (await sequelize.query(
    `INSERT INTO SITIO_USUARIOS (GOOGLE_ID, EMAIL, IDIOMA, FECHA_ALTA, ULTIMO_LOGIN, ES_ADMIN)
     VALUES (CONCAT('pendiente:', MD5(:email)), :email, 'es', NOW(), NOW(), 1)`,
    { replacements: { email }, type: QueryTypes.INSERT }
  )) as [number, number];
  return { id, creado: true };
};

// ---------------------------------------------------------------------------
// Origen del tráfico (para detectar y bloquear bots que se hacen pasar por navegadores)
// ---------------------------------------------------------------------------

export interface FilaTrafico {
  clave: string;
  sesiones: number;
  /** % de esas sesiones que vieron más de una página (el tráfico automatizado casi nunca navega). */
  conNavegacion: number;
}

export interface Trafico {
  dias: number;
  totalSesiones: number;
  porDia: { fecha: string; sesiones: number }[];
  porPais: FilaTrafico[];
  porRed: (FilaTrafico & { ips: number })[];
  porIp: (FilaTrafico & { pais: string; primera: string; ultima: string })[];
  porNavegador: FilaTrafico[];
  porPagina: FilaTrafico[];
}

const FILAS = 15;

export const traficoPorOrigen = async (dias: number): Promise<Trafico> => {
  const p = { desde: new Date(Date.now() - dias * 86_400_000).toISOString().slice(0, 19).replace('T', ' ') };
  const base = 'FROM ANALYTICS_SESSIONS WHERE is_bot = 0 AND session_start >= :desde';
  // "Navegó" = vio más de una página: mide qué parte de las sesiones de ese grupo se comporta como una persona.
  const agrupar = (expr: string, extra = '', orden = 'sesiones DESC') =>
    sequelize.query<{ clave: string | null; sesiones: number; con_nav: number } & Record<string, unknown>>(
      `SELECT ${expr} AS clave, COUNT(*) AS sesiones, ROUND(100 * SUM(page_views > 1) / COUNT(*)) AS con_nav${extra} ${base}
       GROUP BY clave ORDER BY ${orden} LIMIT ${FILAS}`,
      { replacements: p, type: QueryTypes.SELECT }
    );
  const fila = (r: { clave: string | null; sesiones: number; con_nav: number }): FilaTrafico => ({
    clave: limpio(r.clave) || '(vacío)',
    sesiones: Number(r.sesiones),
    conNavegacion: Number(r.con_nav),
  });

  const [total, porDia, porPais, porRed, porIp, porNavegador, porPagina] = await Promise.all([
    seguro('trafico total', 0, () => uno(`SELECT COUNT(*) AS n ${base}`, p)),
    seguro('trafico por dia', [], async () => {
      const filas = await sequelize.query<{ f: string; n: number }>(
        `SELECT DATE_FORMAT(session_start, '%Y-%m-%d') AS f, COUNT(*) AS n ${base} GROUP BY f ORDER BY f`,
        { replacements: p, type: QueryTypes.SELECT }
      );
      return filas.map((r) => ({ fecha: r.f, sesiones: Number(r.n) }));
    }),
    // Las sesiones anteriores a que el servidor dedujera el país de la IP no lo tienen guardado: se resuelve acá,
    // por IP, para que el histórico también quede discriminado.
    seguro('trafico por pais', [], async () => {
      const filas = await sequelize.query<{ ip: string; cc: string; sesiones: number; nav: number }>(
        `SELECT ip_address AS ip, COALESCE(NULLIF(country_code, ''), '') AS cc, COUNT(*) AS sesiones, SUM(page_views > 1) AS nav
         ${base} GROUP BY ip_address, cc LIMIT 50000`,
        { replacements: p, type: QueryTypes.SELECT }
      );
      const acum = new Map<string, { sesiones: number; nav: number }>();
      for (const r of filas) {
        const codigo = limpio(r.cc) || paisDeIp(r.ip) || '';
        const clave = codigo ? etiquetaPais(codigo) : '(sin país)';
        const a = acum.get(clave) ?? { sesiones: 0, nav: 0 };
        a.sesiones += Number(r.sesiones);
        a.nav += Number(r.nav);
        acum.set(clave, a);
      }
      return [...acum.entries()]
        .map(([clave, a]) => ({ clave, sesiones: a.sesiones, conNavegacion: Math.round((100 * a.nav) / a.sesiones) }))
        .sort((x, y) => y.sesiones - x.sesiones)
        .slice(0, 25);
    }),
    seguro('trafico por red', [], async () =>
      (await agrupar(`IF(INSTR(ip_address, ':') > 0, SUBSTRING_INDEX(ip_address, ':', 4), CONCAT(SUBSTRING_INDEX(ip_address, '.', 3), '.0/24'))`, ', COUNT(DISTINCT ip_address) AS ips')).map((r) => ({ ...fila(r), ips: Number(r.ips) }))
    ),
    seguro('trafico por ip', [], async () =>
      (await agrupar('ip_address', `, MAX(country_code) AS pais, DATE_FORMAT(MIN(session_start), '%Y-%m-%d %H:%i') AS primera, DATE_FORMAT(MAX(session_start), '%Y-%m-%d %H:%i') AS ultima`)).map((r) => ({
        ...fila(r),
        pais: limpio(r.pais as string | null) || paisDeIp(limpio(r.clave)) || '',
        primera: String(r.primera ?? ''),
        ultima: String(r.ultima ?? ''),
      }))
    ),
    seguro('trafico por navegador', [], async () => (await agrupar('SUBSTRING(user_agent, 1, 150)')).map(fila)),
    seguro('trafico por pagina', [], async () => (await agrupar('SUBSTRING(landing_page, 1, 120)')).map(fila)),
  ]);

  return { dias, totalSesiones: total, porDia, porPais, porRed, porIp, porNavegador, porPagina };
};
