import { Router } from 'express';
import { DynamicFormController } from '../controllers/DynamicFormController.js';
import { authMiddleware } from '../middlewares/auth.js';

const router = Router();
const controller = new DynamicFormController();

router.use(authMiddleware);

router.get('/:codform/structure', controller.getStructure.bind(controller));
router.get('/:codform/records', controller.listRecords.bind(controller));
router.post('/:codform/records', controller.createRecord.bind(controller));
router.put('/:codform/records/:id', controller.updateRecord.bind(controller));
router.delete('/:codform/records/:id', controller.deleteRecord.bind(controller));

export default router;