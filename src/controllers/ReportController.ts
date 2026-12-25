import { getPrisma } from '../lib/prisma.js';
import { tenantIdForLoggedUser } from '../services/saldoFinanceiro.js';
import { generateExtratoFinanceiro } from '../services/extratoFinanceiro.js';

type Res = {
  status(code: number): Res;
  json(body: any): void;
};

type Req = {
  query: any;
  user?: any;
};

export class ReportController {
  async generateExtrato(req: Req, res: Res) {
    const now = new Date();
    const year = parseInt(String(req.query.year || now.getFullYear()), 10);
    const monthRaw = String(req.query.month || '');
    const month = monthRaw ? parseInt(monthRaw, 10) : null;
    const accountRaw = String(req.query.accountId || '');
    const accountId = accountRaw ? parseInt(accountRaw, 10) : null;

    if (!Number.isFinite(year) || year < 1) {
      return res.status(400).json({ message: 'Informe um ano válido.' });
    }
    if (month != null && (!Number.isFinite(month) || month < 1 || month > 12)) {
      return res.status(400).json({ message: 'Informe um mês válido.' });
    }
    if (accountId != null && (!Number.isFinite(accountId) || accountId < 1)) {
      return res.status(400).json({ message: 'Informe uma conta válida.' });
    }

    try {
      const prisma = await getPrisma();
      const tenantId = await tenantIdForLoggedUser(prisma, String(req.user?.id || ''));
      if (!tenantId) {
        return res.status(403).json({ message: 'Usuário sem tenant vinculado.' });
      }
      const extrato = await generateExtratoFinanceiro(prisma, tenantId, year, month, accountId);
      res.json(extrato);
    } catch (error: any) {
      const status = Number(error?.status) || 500;
      const message =
        status === 404
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Não foi possível gerar o extrato financeiro.';
      if (status >= 500) console.error('[ReportController] error:', error);
      res.status(status).json({ message });
    }
  }
}
