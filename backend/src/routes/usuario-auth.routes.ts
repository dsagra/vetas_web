import { Router } from 'express';
import { google, logout, me } from '../controllers/usuario-auth.controller';
import { usuarioOpcional } from '../middlewares/usuarioAuth';

const router = Router();

/** POST /api/auth/google { idToken } */
router.post('/google', google);

/** POST /api/auth/logout */
router.post('/logout', logout);

/** GET /api/auth/me — devuelve la sesión si hay, o null (nunca 401: es un estado normal). */
router.get('/me', usuarioOpcional, me);

export default router;
