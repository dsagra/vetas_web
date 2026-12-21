import { Request, Response, NextFunction } from 'express';
import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import { COOKIE_ADMIN } from './adminSesion';
import { sesionAdminVigente } from '../services/admin-auth.service';
import { registrarActividad, Cambio } from '../services/anunciante-actividad.service';
import { clientIp } from '../utils/request';

/** Nombre legible de cada columna editable de USUARIOS (ver LIMITES_PERFIL en anunciantes.controller.ts). */
const ETIQUETAS_PERFIL: Record<string, string> = {
  EMPRESA: 'Nombre de la empresa', EMAIL: 'Email', DIRE: 'Dirección', CIUDAD: 'Ciudad', CPOSTAL: 'Código postal',
  PROV: 'Provincia', PAIS: 'País', TEL: 'Teléfono', SITE: 'Sitio web', WHATSAPP: 'WhatsApp', FACEBOOK: 'Facebook',
  INSTAGRAM: 'Instagram', LINKEDIN: 'LinkedIn', TIKTOK: 'TikTok', YOUTUBE: 'YouTube', TWITTER: 'Twitter',
  DESCRIPT: 'Descripción (es)', DESCRIPT_2: 'Descripción 2', DESCRIPT_EN: 'Descripción (en)', DESCRIPT_BR: 'Descripción (pt)',
};
const COLUMNAS = Object.keys(ETIQUETAS_PERFIL);

const corto = (v: unknown, n = 200): string => {
  const s = String(v ?? '').trim();
  return s.length > n ? `${s.slice(0, n)}…` : s;
};

const leerPerfil = async (id: number): Promise<Record<string, unknown> | null> => {
  const [fila] = await sequelize.query<Record<string, unknown>>(
    `SELECT ${COLUMNAS.join(', ')} FROM USUARIOS WHERE ID = :id`,
    { replacements: { id }, type: QueryTypes.SELECT }
  );
  return fila ?? null;
};

/** Texto de referencia del elemento tocado, sacado del body si vino (título, nombre de rubro…). */
const referencia = (req: Request): string => {
  const b = req.body ?? {};
  const t = b.titulo ?? b.video ?? b.descripcion ?? b.rubro;
  return typeof t === 'string' && t.trim() ? ` «${corto(t, 80)}»` : '';
};

const hayArchivo = (req: Request): boolean => {
  const f: any = (req as any).files;
  return !!req.file || (Array.isArray(f) ? f.length > 0 : !!f && Object.values(f).some((x: any) => x?.length));
};

/** Qué hizo el cliente, según la ruta. null = no vale la pena registrarlo. */
const describir = (req: Request): { accion: string; texto: string } | null => {
  const p = req.path.replace(/\/+$/, '');
  const [, recurso, id, sub] = p.split('/');
  const ref = referencia(req);
  const n = id ? ` #${id}` : '';
  switch (recurso) {
    case 'password': return { accion: 'password', texto: 'Cambió su contraseña' };
    case 'logo': return { accion: 'logo', texto: 'Cambió el logo' };
    case 'productos':
      if (!id) return { accion: 'producto', texto: hayArchivo(req) ? `Subió una foto/producto nuevo${ref}` : `Agregó un producto${ref}` };
      if (sub === 'eliminar') return { accion: 'producto', texto: `Eliminó el producto${n}` };
      if (sub === 'mover') return { accion: 'producto', texto: `Reordenó el producto${n}` };
      return { accion: 'producto', texto: `Editó el producto${n}${hayArchivo(req) ? ' (con foto nueva)' : ''}${ref}` };
    case 'noticias':
      if (!id) return { accion: 'noticia', texto: `Publicó una noticia${ref}` };
      if (sub === 'eliminar') return { accion: 'noticia', texto: `Eliminó la noticia${n}` };
      return { accion: 'noticia', texto: `Editó la noticia${n}${ref}` };
    case 'videos':
      if (!id) return { accion: 'video', texto: `Agregó un video${ref}` };
      if (sub === 'eliminar') return { accion: 'video', texto: `Eliminó el video${n}` };
      return { accion: 'video', texto: `Editó el video${n}${ref}` };
    case 'rubros-guia': return { accion: 'rubros', texto: 'Cambió sus rubros de la Guía' };
    case 'mis-banners':
      if (!id) return { accion: 'banner', texto: 'Subió un banner nuevo' };
      return { accion: 'banner', texto: `Eliminó el banner${n}` };
    default: return null;
  }
};

/** Se monta después de requireAnunciante en los POST que modifican la ficha. Cuando la respuesta sale con
 *  éxito anota la acción; en /perfil compara la ficha antes y después para listar qué campos cambiaron. */
export const registrarActividadAnunciante = async (req: Request, res: Response, next: NextFunction) => {
  const sesion = req.anunciante;
  if (!sesion) return next();

  const esPerfil = req.path.replace(/\/+$/, '') === '/perfil';
  let antes: Record<string, unknown> | null = null;
  if (esPerfil) antes = await leerPerfil(sesion.id).catch(() => null);

  res.on('finish', () => {
    if (res.statusCode >= 400) return;
    void (async () => {
      try {
        const porAdmin = !!(await sesionAdminVigente(req.cookies?.[COOKIE_ADMIN]).catch(() => null));
        const base = { clientId: sesion.id, empresa: sesion.empresa, porAdmin, ip: clientIp(req) };

        if (esPerfil) {
          const despues = await leerPerfil(sesion.id);
          if (!antes || !despues) return;
          const cambios: Cambio[] = COLUMNAS
            .filter((c) => String(antes![c] ?? '').trim() !== String(despues[c] ?? '').trim())
            .map((c) => ({ campo: ETIQUETAS_PERFIL[c], antes: corto(antes![c]), despues: corto(despues[c]) }));
          if (cambios.length === 0) return; // guardó sin tocar nada
          await registrarActividad({
            ...base,
            accion: 'perfil',
            descripcion: `Modificó sus datos: ${cambios.map((c) => c.campo).join(', ')}`,
            cambios,
          });
          return;
        }

        const d = describir(req);
        if (d) await registrarActividad({ ...base, accion: d.accion, descripcion: d.texto });
      } catch (e) {
        console.error('[actividad] error:', e);
      }
    })();
  });
  next();
};
