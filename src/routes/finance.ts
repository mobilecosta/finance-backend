import { Router } from 'express';
import { FinanceController } from '../controllers/FinanceController.js';
import { ClientController } from '../controllers/ClientController.js';
import { SettingsController } from '../controllers/SettingsController.js';
import { ReportController } from '../controllers/ReportController.js';
import { authMiddleware } from '../middlewares/auth.js';
import { initializeDemoEnvironment } from '../services/demoEnvironment.js';

const router = Router();
const financeController = new FinanceController();
const clientController = new ClientController();
const settingsController = new SettingsController();
const reportController = new ReportController();

// Todas as rotas de finanças requerem autenticação
router.use(authMiddleware);

router.get('/dashboard/metrics', financeController.getDashboard);

type DemoResponse = {
  status(code: number): DemoResponse;
  json(body: unknown): void;
};

router.post('/demo-environment', async (_req: unknown, res: DemoResponse) => {
  try {
    const result = await initializeDemoEnvironment();
    res.json({
      message: 'Ambiente de testes inicializado.',
      ...result,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Não foi possível inicializar o ambiente de testes.';
    res.status(500).json({ message });
  }
});

router.get('/accounts', financeController.getAccounts);
router.get('/accounts/:id', financeController.getAccount);
router.post('/accounts', financeController.createAccount);
router.put('/accounts/:id', financeController.updateAccount);
router.delete('/accounts/:id', financeController.deleteAccount);

router.get('/categories', financeController.getCategories);
router.get('/categories/:id', financeController.getCategory);
router.post('/categories', financeController.createCategory);
router.put('/categories/:id', financeController.updateCategory);
router.delete('/categories/:id', financeController.deleteCategory);

router.get('/saldos-financeiros/lista', financeController.listSaldosFinanceiros);
router.get('/saldos-financeiros', financeController.getSaldoFinanceiro);
router.post('/saldos-financeiros/recompose', financeController.recomposeSaldosFinanceiros);
router.get('/transactions', financeController.getTransactions);
router.get('/reports/extrato', reportController.generateExtrato);
router.post('/transactions', financeController.createTransaction);
router.put('/transactions/:id', financeController.updateTransaction);
router.delete('/transactions/:id', financeController.deleteTransaction);

router.get('/clients', clientController.getClients);
router.get('/clients/:id', clientController.getClient);
router.post('/clients', clientController.createClient);
router.put('/clients/:id', clientController.updateClient);
router.delete('/clients/:id', clientController.deleteClient);

router.get('/lookups/ibge', clientController.lookupIbge);
router.get('/lookups/ctribnac', clientController.lookupCTribNac);
router.get('/lookups/nbs', clientController.lookupNbs);
router.get('/lookups/cnpj/:cnpj', clientController.lookupCnpj);

router.get('/settings/acbr', settingsController.getAcbrSettings);
router.put('/settings/acbr', settingsController.saveAcbrSettings);
router.delete('/settings/acbr', settingsController.deleteAcbrSettings);

router.get('/settings/migration-tabs', settingsController.getMigrationTabsSettings);
router.put('/settings/migration-tabs', settingsController.saveMigrationTabsSettings);

router.get('/settings/company-acbr-environments', settingsController.getCompanyAcbrEnvironments);
router.put('/settings/company-acbr-environments', settingsController.saveCompanyAcbrEnvironment);

export default router;
