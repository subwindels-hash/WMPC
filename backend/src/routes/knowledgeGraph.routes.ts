
import { Router } from 'express';
import * as c from '../controllers/knowledgeGraph.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
const router = Router();
router.use(authenticate);
router.get('/nodes', c.listNodes);
router.post('/nodes', c.createNode);
router.post('/edges', c.createEdge);
router.get('/search', c.search);
export { router as knowledgeGraphRoutes };
