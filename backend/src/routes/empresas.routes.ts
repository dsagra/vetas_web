import { Router } from 'express';
import { listado, perfil, visita, irAlSitio, consulta } from '../controllers/empresas.controller';

const router = Router();

/** GET /api/empresas — empresas activas (id y nombre) */
router.get('/', listado);

/** GET /api/empresas/:id?lang=es|en|br — datos de la página de una empresa */
router.get('/:id', perfil);

/** POST /api/empresas/:id/visita — cuenta la visita y el origen (c, p, inf) */
router.post('/:id/visita', visita);

/** GET /api/empresas/:id/ir/web — cuenta el clic y redirige al sitio de la empresa */
router.get('/:id/ir/web', irAlSitio);

/** POST /api/empresas/:id/consulta — formulario de contacto (reCAPTCHA) */
router.post('/:id/consulta', consulta);

export default router;
