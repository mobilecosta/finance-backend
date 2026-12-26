import { Router } from 'express';
import { MenuController } from '../controllers/MenuController.js';

const router = Router();
const menuController = new MenuController();

router.get('/', menuController.getMenu);
router.get('/tree', menuController.getMenuTree);
router.get('/systems', menuController.getSystems);

export default router;
