import { Router } from 'express';
import { MenuController } from '../controllers/MenuController.js';

const router = Router();
const menuController = new MenuController();

router.get('/', menuController.getMenu.bind(menuController));
router.get('/:codsis', menuController.getMenu.bind(menuController));
router.get('/tree', menuController.getMenuTree.bind(menuController));
router.get('/tree/:codsis', menuController.getMenuTree.bind(menuController));
router.get('/systems', menuController.getSystems.bind(menuController));

export default router;
