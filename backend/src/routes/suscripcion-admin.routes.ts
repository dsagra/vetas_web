import { Router } from 'express';
import { requireAdminKey } from '../middlewares/adminAuth';
import {
  estadisticas,
  lista,
  desactivar,
  eliminar,
  describirTabla,
  distribucionDeValores,
  previewImportarUsuarios,
  importarUsuarios,
  previewImportarEmails,
  importarEmails,
} from '../controllers/suscripcion-admin.controller';

const router = Router();

// Misma ADMIN_API_KEY que ya protege /api/analytics/reports y /api/admin/newsletter.
router.use(requireAdminKey);

router.get('/estadisticas', estadisticas);
router.get('/lista', lista);
router.post('/desactivar', desactivar);
router.post('/eliminar', eliminar);
router.get('/tabla/:nombre', describirTabla);
router.get('/tabla/:nombre/distribucion', distribucionDeValores);
router.get('/importar-usuarios/preview', previewImportarUsuarios);
router.post('/importar-usuarios', importarUsuarios);
router.get('/importar-emails/preview', previewImportarEmails);
router.post('/importar-emails', importarEmails);

export default router;
