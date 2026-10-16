import { Router } from 'express';
import { requireAdminKey } from '../middlewares/adminAuth';
import { crear, listar, tanda, estado, preview, anunciantes } from '../controllers/newsletter.controller';

const router = Router();

/** GET /api/admin/newsletter/estado?key=TU_ADMIN_API_KEY — pantalla HTML para abrir en el navegador.
 *  Se autentica por query string (su propia validación, ver el controller), no por header, así que va
 *  ANTES de requireAdminKey para no pasar por esa validación basada en header. */
router.get('/estado', estado);

// Todo lo demás acá es solo para el cron/vos, nunca público: misma ADMIN_API_KEY que ya protege
// /api/analytics/reports.
router.use(requireAdminKey);

/** POST /api/admin/newsletter/campanias { asunto, html, texto } */
router.post('/campanias', crear);

/** GET /api/admin/newsletter/campanias */
router.get('/campanias', listar);

/** POST /api/admin/newsletter/tanda?lote=3 — esto es lo que pega el cron de cPanel */
router.post('/tanda', tanda);

/** POST /api/admin/newsletter/anunciantes?revista=530 — arma a mano el envío a anunciantes de esa revista */
router.post('/anunciantes', anunciantes);

/** POST /api/admin/newsletter/preview?idioma=es&to=alguien@mail.com */
router.post('/preview', preview);

export default router;
