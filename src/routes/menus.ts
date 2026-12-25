import { Router } from 'express';
import { MenuController } from '../controllers/MenuController.js';
import { authMiddleware } from '../middlewares/auth.js';

const router = Router();
const controller = new MenuController();

router.use(authMiddleware);

router.get('/:codsis', controller.listBySystem.bind(controller));
router.get('/', controller.listBySystem.bind(controller));

export default router;