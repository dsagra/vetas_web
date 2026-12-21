import { Router } from 'express';
import { login, logout, me, resumen, banners, origenes, serieDiaria, historialTotal, soloAdministrador, obtenerPerfilEditable, actualizarPerfil, subirLogo, asignarPassword, cambiarPassword } from '../controllers/anunciantes.controller';
import { conSubida, conSubidaLogo, rubros, productos, crear, actualizar, eliminar, mover } from '../controllers/anunciante-productos.controller';
import { conSubidaNoticia, noticias, crear as crearNoticia, actualizar as actualizarNoticia, eliminar as eliminarNoticia } from '../controllers/anunciante-noticias.controller';
import { rubrosGuia, guardarRubrosGuia } from '../controllers/anunciante-rubros.controller';
import { videos, crear as crearVideo, actualizar as actualizarVideo, eliminar as eliminarVideo } from '../controllers/anunciante-videos.controller';
import { conSubidaBanner, misBanners, subirBanner, borrarBanner } from '../controllers/anunciante-banners.controller';
import { requireAnunciante } from '../middlewares/anuncianteAuth';
import { registrarActividadAnunciante } from '../middlewares/anuncianteActividad';
import { requireAdminKey } from '../middlewares/adminAuth';

const router = Router();

// Público (es el propio login)
router.post('/login', login);
router.post('/logout', logout);

// Requiere sesión de anunciante (cookie httpOnly, ver anuncianteAuth.ts)
router.get('/me', requireAnunciante, me);
router.get('/resumen', requireAnunciante, soloAdministrador, resumen);
router.get('/banners', requireAnunciante, soloAdministrador, banners);
router.get('/origenes', requireAnunciante, soloAdministrador, origenes);
router.get('/serie-diaria', requireAnunciante, soloAdministrador, serieDiaria);
router.get('/historial', requireAnunciante, soloAdministrador, historialTotal);
router.get('/perfil', requireAnunciante, obtenerPerfilEditable);
// Todo POST que modifica la ficha queda anotado en ANUNCIANTES_ACTIVIDAD (lo ve el admin en /vetas-admin/actividad).
router.post(/^\/(perfil|password|logo|productos|noticias|rubros-guia|videos|mis-banners)(\/|$)/, requireAnunciante, registrarActividadAnunciante);
// POST y no PUT: el .htaccess de la raíz tiene una regla vieja de FrontPage que bloquea PUT/DELETE
// en todo el sitio a nivel de Apache (<Limit PUT DELETE> deny from all) — nunca llegaría a esta ruta.
router.post('/perfil', requireAnunciante, actualizarPerfil);
router.post('/password', requireAnunciante, cambiarPassword);
router.post('/logo', requireAnunciante, conSubidaLogo, subirLogo);

// "Mis productos": fotos de producto de la ficha (no las del slider de portada ni el logo, ver el
// comentario al principio de anunciante-productos.service.ts). Alta/edición/borrado van por POST, no
// PUT/DELETE, por la misma regla de Apache que ya afecta a /perfil.
router.get('/rubros', requireAnunciante, rubros);
router.get('/productos', requireAnunciante, productos);
router.post('/productos', requireAnunciante, conSubida, crear);
router.post('/productos/:id', requireAnunciante, conSubida, actualizar);
router.post('/productos/:id/eliminar', requireAnunciante, eliminar);
router.post('/productos/:id/mover', requireAnunciante, mover);

// "Mis noticias": gacetillas de prensa de la empresa (tabla NOTAS). Se publican al instante, ver el
// comentario al principio de anunciante-noticias.service.ts sobre HOMEPAGE.
router.get('/noticias', requireAnunciante, noticias);
router.post('/noticias', requireAnunciante, conSubidaNoticia, crearNoticia);
router.post('/noticias/:id', requireAnunciante, conSubidaNoticia, actualizarNoticia);
router.post('/noticias/:id/eliminar', requireAnunciante, eliminarNoticia);

// "Mis rubros": en qué categorías de la Guía Internacional aparece la empresa (tabla CLIRUB). Nada que
// ver con /rubros de arriba (esa es FOTOS.RUBRO, la agrupación dentro de la propia ficha) — ver el
// comentario al principio de anunciante-rubros.service.ts.
router.get('/rubros-guia', requireAnunciante, rubrosGuia);
router.post('/rubros-guia', requireAnunciante, guardarRubrosGuia);

// "Mis videos": videos de YouTube de la ficha (tabla VIDEOS, TIPO=0). Sin archivos que subir (es solo
// texto), por eso no hace falta multipart acá como en productos/noticias.
router.get('/videos', requireAnunciante, videos);
router.post('/videos', requireAnunciante, crearVideo);
router.post('/videos/:id', requireAnunciante, actualizarVideo);
router.post('/videos/:id/eliminar', requireAnunciante, eliminarVideo);

// "Mis banners": ver los banners propios con sus estadísticas, borrarlos (baja lógica) y subir uno nuevo.
// Distinto de GET /banners de arriba (esa es solo la tabla de estadísticas del panel). POST y no DELETE por la
// misma regla de Apache de siempre.
router.get('/mis-banners', requireAnunciante, misBanners);
router.post('/mis-banners', requireAnunciante, conSubidaBanner, subirBanner);
router.post('/mis-banners/:id/eliminar', requireAnunciante, borrarBanner);

// Admin únicamente: así se da de alta o se resetea el acceso de un cliente
router.post('/:id/password', requireAdminKey, asignarPassword);

export default router;
