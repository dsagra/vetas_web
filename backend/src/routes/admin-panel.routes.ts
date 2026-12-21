import { Router } from 'express';
import { requireAdminSesion } from '../middlewares/adminSesion';
import {
  login,
  loginGoogle,
  accesos,
  trafico,
  darAcceso,
  cambiarAccesoUsuario,
  logout,
  me,
  estadisticas,
  anunciantes,
  actividad,
  entrarComoAnunciante,
  generarClaveAnunciante,
  noticias,
  crearNoticia,
  actualizarNoticia,
  eliminarNoticia,
  conSubidaNoticia,
  vetasIa,
} from '../controllers/admin-panel.controller';

const router = Router();

// Público (es el propio login)
router.post('/login', login);
router.post('/login-google', loginGoogle);
router.post('/logout', logout);

// Todo lo demás exige la sesión de administrador general. Alta/edición/borrado por POST, no PUT/DELETE:
// el .htaccess de la raíz bloquea esos verbos a nivel de Apache (ver anunciantes.routes.ts).
router.use(requireAdminSesion);
router.get('/me', me);
router.get('/estadisticas', estadisticas);
router.get('/trafico', trafico);
router.get('/vetas-ia', vetasIa);
router.get('/accesos', accesos);
router.post('/accesos', darAcceso);
router.post('/accesos/:id', cambiarAccesoUsuario);
router.get('/anunciantes', anunciantes);
router.post('/anunciantes/:id/entrar', entrarComoAnunciante);
router.post('/anunciantes/:id/password', generarClaveAnunciante);
router.get('/actividad', actividad);
router.get('/noticias', noticias);
router.post('/noticias', conSubidaNoticia, crearNoticia);
router.post('/noticias/:id', conSubidaNoticia, actualizarNoticia);
router.post('/noticias/:id/eliminar', eliminarNoticia);

export default router;
