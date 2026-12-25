import { getPrisma } from '../lib/prisma.js';
import { parsePagination, paginatedResponse } from '../lib/pagination.js';
import { getSaldoFinanceiro, recomposeSaldosFinanceiros, refreshSaldosFinanceiros, tenantIdForLoggedUser } from '../services/saldoFinanceiro.js';

type Res = {
  status(code: number): Res;
  json(body: any): void;
  setHeader(name: string, value: string): void;
};

type Req = {
  headers: { authorization?: string };
  body?: any;
  query: any;
  params: any;
  user?: any;
};

function handleFinanceError(error: any, res: Res) {
  console.error('[FinanceController] error:', error);
  const code = error?.code || error?.name;
  let message = 'Erro interno no servidor ao acessar o banco de dados.';
  if (code === 'P1001') {
    message = 'Não foi possível conectar ao banco de dados (P1001).';
  } else if (code === 'P2021') {
    message = 'Tabela do banco de dados não encontrada (P2021). Execute as migrations.';
  } else if (code === 'P2022') {
    message = 'Coluna do banco de dados não encontrada (P2022). Execute as migrations.';
  } else if (code === 'P2024') {
    message = 'Tempo esgotado no pool de conexões do banco de dados (P2024).';
  } else if (typeof code === 'string' && code.startsWith('P')) {
    message = `Erro de banco de dados (${code}).`;
  }
  res.status(500).json({ message, error: message, code: code || undefined });
}

async function requireLoggedTenant(req: Req, res: Res, prisma: any): Promise<number | null> {
  const tenantId = await tenantIdForLoggedUser(prisma, String(req.user?.id || ''));
  if (!tenantId) {
    res.status(403).json({ message: 'Usuário sem tenant vinculado.' });
    return null;
  }
  return tenantId;
}

export class FinanceController {
  async getDashboard(req: Req, res: Res) {
    const user = req.user;
    const userId = user.id;
    const period = String(req.query.period || 'month');
    const yearParam = parseInt(String(req.query.year || ''), 10);
    const monthParam = parseInt(String(req.query.month || ''), 10);

    try {
      const prisma = await getPrisma();
      const tenantId = await requireLoggedTenant(req, res, prisma);
      if (!tenantId) return;
      const rawTransactions = await prisma.transaction.findMany({
        where: { userId: String(userId) },
        include: { category: true },
        orderBy: { date: 'desc' },
      });

      const allTransactions = rawTransactions.filter((t: any) => {
        const dateStr = String(t.date || '');
        if (!Number.isFinite(yearParam)) return true;
        const yearPrefix = String(yearParam).padStart(4, '0');
        if (period === 'year' || !Number.isFinite(monthParam) || monthParam < 1 || monthParam > 12) {
          return dateStr.startsWith(`${yearPrefix}-`);
        }
        if (period === 'quarter') {
          const quarterStart = Math.floor((monthParam - 1) / 3) * 3 + 1;
          const quarterMonths = [quarterStart, quarterStart + 1, quarterStart + 2].map(
            (m) => `${yearPrefix}-${String(m).padStart(2, '0')}`
          );
          return quarterMonths.some((prefix) => dateStr.startsWith(prefix));
        }
        const monthPrefix = `${yearPrefix}-${String(monthParam).padStart(2, '0')}`;
        return dateStr.startsWith(monthPrefix);
      });

      const balanceYear = Number.isFinite(yearParam) ? yearParam : new Date().getFullYear();
      const selectedMonth = Number.isFinite(monthParam) && monthParam >= 1 && monthParam <= 12
        ? monthParam
        : new Date().getMonth() + 1;
      let periodStartMonth = selectedMonth;
      let balanceMonth = selectedMonth;
      if (period === 'year') {
        periodStartMonth = 1;
        balanceMonth = 12;
      }
      if (period === 'quarter') {
        periodStartMonth = Math.floor((selectedMonth - 1) / 3) * 3 + 1;
        balanceMonth = periodStartMonth + 2;
      }
      const previousYear = periodStartMonth === 1 ? balanceYear - 1 : balanceYear;
      const previousMonth = periodStartMonth === 1 ? 12 : periodStartMonth - 1;
      const saldoAnteriorPeriodo = await getSaldoFinanceiro(prisma, previousYear, previousMonth, tenantId);
      const saldoFinanceiro = await getSaldoFinanceiro(prisma, balanceYear, balanceMonth, tenantId);
      const totalBalance = saldoFinanceiro.saldo;
      const totalIncome = allTransactions.filter((t: any) => t.type === 'income').reduce((acc: number, t: any) => acc + Number(t.amount), 0);
      const totalExpense = allTransactions.filter((t: any) => t.type === 'expense').reduce((acc: number, t: any) => acc + Number(t.amount), 0);
      const transactionCount = allTransactions.length;
      const recentTransactions = allTransactions.slice(0, 5);

      const monthMap: Record<string, { income: number; expense: number }> = {};
      for (const t of allTransactions) {
        const month = t.date.substring(0, 7);
        if (!monthMap[month]) monthMap[month] = { income: 0, expense: 0 };
        if (t.type === 'income') monthMap[month].income += Number(t.amount);
        else monthMap[month].expense += Number(t.amount);
      }
      const monthlyData = Object.entries(monthMap)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, data]) => ({ month, ...data }));

      const catMap: Record<string, { amount: number; count: number }> = {};
      for (const t of allTransactions) {
        const catName = t.category?.name || 'Sem categoria';
        if (!catMap[catName]) catMap[catName] = { amount: 0, count: 0 };
        catMap[catName].amount += Number(t.amount);
        catMap[catName].count++;
      }
      const totalCatAmount = Object.values(catMap).reduce((s, c) => s + c.amount, 0);
      const categoryDistribution = Object.entries(catMap).map(([category, data]) => ({
        category,
        amount: data.amount,
        percentage: totalCatAmount > 0 ? Math.round((data.amount / totalCatAmount) * 100) : 0,
      }));

      res.json({
        totalBalance,
        saldoAnterior: saldoAnteriorPeriodo.saldo,
        totalIncome,
        totalExpense,
        transactionCount,
        monthlyData,
        categoryDistribution,
        recentTransactions,
        saldoFinanceiro,
      });
    } catch (error) {
      console.error('Dashboard error:', error);
      handleFinanceError(error, res);
    }
  }

  // ============ ACCOUNTS ============

  async getAccounts(req: Req, res: Res) {
    const user = req.user;
    const userId = user.id;
    const { page, pageSize, skip } = parsePagination(req.query);
    try {
      const prisma = await getPrisma();
      const [accounts, total] = await Promise.all([
        prisma.account.findMany({
          where: { userId: String(userId) },
          orderBy: { createdAt: 'desc' },
          skip,
          take: pageSize,
        }),
        prisma.account.count({ where: { userId: String(userId) } }),
      ]);
      res.json(paginatedResponse(accounts, total, pageSize, skip));
    } catch (error) {
      handleFinanceError(error, res);
    }
  }

  async getAccount(req: Req, res: Res) {
    const { id } = req.params;
    try {
      const prisma = await getPrisma();
      const account = await prisma.account.findUnique({ where: { id: Number(id) } });
      if (!account) return res.status(404).json({ error: 'Account not found' });
      res.json(account);
    } catch (error) {
      handleFinanceError(error, res);
    }
  }

  async createAccount(req: Req, res: Res) {
    const user = req.user;
    const { name, type, balance, color, icon } = req.body;
    try {
      const prisma = await getPrisma();
      const account = await prisma.account.create({
        data: {
          tenantId: 1,
          userId: user.id,
          name,
          type: type || 'checking',
          balance: balance || 0,
          color: color || '#3b82f6',
          icon: icon || 'wallet.pass',
        },
      });
      res.status(201).json(account);
    } catch (error) {
      handleFinanceError(error, res);
    }
  }

  async updateAccount(req: Req, res: Res) {
    const { id } = req.params;
    const { name, type, balance, color, icon } = req.body;
    try {
      const prisma = await getPrisma();
      const account = await prisma.account.update({
        where: { id: Number(id) },
        data: { name, type, balance, color, icon },
      });
      res.json(account);
    } catch (error) {
      handleFinanceError(error, res);
    }
  }

  async deleteAccount(req: Req, res: Res) {
    const { id } = req.params;
    try {
      const prisma = await getPrisma();
      await prisma.account.delete({ where: { id: Number(id) } });
      res.json({ message: 'Account deleted' });
    } catch (error) {
      handleFinanceError(error, res);
    }
  }

  // ============ CATEGORIES ============

  async getCategories(req: Req, res: Res) {
    const user = req.user;
    const userId = user.id;
    const { page, pageSize, skip } = parsePagination(req.query);
    try {
      const prisma = await getPrisma();
      const [categories, total] = await Promise.all([
        prisma.category.findMany({
          where: { userId: String(userId) },
          orderBy: { name: 'asc' },
          skip,
          take: pageSize,
        }),
        prisma.category.count({ where: { userId: String(userId) } }),
      ]);
      res.json(paginatedResponse(categories, total, pageSize, skip));
    } catch (error) {
      handleFinanceError(error, res);
    }
  }

  async getCategory(req: Req, res: Res) {
    const { id } = req.params;
    try {
      const prisma = await getPrisma();
      const category = await prisma.category.findUnique({ where: { id: Number(id) } });
      if (!category) return res.status(404).json({ error: 'Category not found' });
      res.json(category);
    } catch (error) {
      handleFinanceError(error, res);
    }
  }

  async createCategory(req: Req, res: Res) {
    const user = req.user;
    const { name, type, color, icon } = req.body;
    try {
      const prisma = await getPrisma();
      const category = await prisma.category.create({
        data: {
          tenantId: 1,
          userId: user.id,
          name,
          type: type || 'expense',
          color: color || '#3b82f6',
          icon: icon || 'tag.fill',
        },
      });
      res.status(201).json(category);
    } catch (error) {
      handleFinanceError(error, res);
    }
  }

  async updateCategory(req: Req, res: Res) {
    const { id } = req.params;
    const { name, type, color, icon } = req.body;
    try {
      const prisma = await getPrisma();
      const category = await prisma.category.update({
        where: { id: Number(id) },
        data: { name, type, color, icon },
      });
      res.json(category);
    } catch (error) {
      handleFinanceError(error, res);
    }
  }

  async deleteCategory(req: Req, res: Res) {
    const { id } = req.params;
    try {
      const prisma = await getPrisma();
      await prisma.category.delete({ where: { id: Number(id) } });
      res.json({ message: 'Category deleted' });
    } catch (error) {
      handleFinanceError(error, res);
    }
  }

  // ============ TRANSACTIONS ============

  async recomposeSaldosFinanceiros(req: Req, res: Res) {
    try {
      const prisma = await getPrisma();
      const tenantId = await requireLoggedTenant(req, res, prisma);
      if (!tenantId) return;
      const result = await recomposeSaldosFinanceiros(prisma, tenantId);
      res.json({
        message: 'Saldos recompostos a partir das transações.',
        competencias: result.competencias,
        saldos: result.saldos,
      });
    } catch (error) {
      handleFinanceError(error, res);
    }
  }

  async listSaldosFinanceiros(req: Req, res: Res) {
    const { page, pageSize, skip } = parsePagination(req.query);
    try {
      const prisma = await getPrisma();
      const tenantId = await requireLoggedTenant(req, res, prisma);
      if (!tenantId) return;
      await recomposeSaldosFinanceiros(prisma, tenantId);
      const where = { tenantId };
      const [rows, total] = await Promise.all([
        prisma.saldoFinanceiro.findMany({
          where,
          orderBy: [{ ano: 'desc' }, { mes: 'desc' }],
          skip,
          take: pageSize,
        }),
        prisma.saldoFinanceiro.count({ where }),
      ]);
      const items = rows.map((row: any) => ({
        id: row.id,
        ano: row.ano,
        mes: row.mes,
        totalEntradas: Number(row.totalEntradas),
        totalSaidas: Number(row.totalSaidas),
        saldoAnterior: Number(row.saldoAnterior),
        saldo: Number(row.saldo),
      }));
      res.json(paginatedResponse(items, total, pageSize, skip));
    } catch (error) {
      handleFinanceError(error, res);
    }
  }

  async getSaldoFinanceiro(req: Req, res: Res) {
    const now = new Date();
    const ano = parseInt(String(req.query.year || now.getFullYear()), 10);
    const mes = parseInt(String(req.query.month || now.getMonth() + 1), 10);

    if (!Number.isFinite(ano) || !Number.isFinite(mes) || mes < 1 || mes > 12) {
      return res.status(400).json({ message: 'Informe ano e mês válidos.' });
    }

    try {
      const prisma = await getPrisma();
      const tenantId = await requireLoggedTenant(req, res, prisma);
      if (!tenantId) return;
      const saldoFinanceiro = await getSaldoFinanceiro(prisma, ano, mes, tenantId);
      res.json(saldoFinanceiro);
    } catch (error) {
      handleFinanceError(error, res);
    }
  }

  async getTransactions(req: Req, res: Res) {
    const user = req.user;
    const userId = user.id;
    const { page, pageSize, skip } = parsePagination(req.query);
    const yearParam = parseInt(String(req.query.year || ''), 10);
    const monthParam = parseInt(String(req.query.month || ''), 10);
    const where: { userId: string; date?: { startsWith: string } } = { userId: String(userId) };

    if (Number.isFinite(yearParam) && yearParam >= 1) {
      if (Number.isFinite(monthParam) && monthParam >= 1 && monthParam <= 12) {
        where.date = { startsWith: `${yearParam}-${String(monthParam).padStart(2, '0')}` };
      } else {
        where.date = { startsWith: String(yearParam) };
      }
    }

    try {
      const prisma = await getPrisma();
      const tenantId = await requireLoggedTenant(req, res, prisma);
      if (!tenantId) return;
      const [transactions, total] = await Promise.all([
        prisma.transaction.findMany({
          where,
          include: { category: true, account: true },
          orderBy: { date: 'desc' },
          skip,
          take: pageSize,
        }),
        prisma.transaction.count({ where }),
      ]);
      const saldoFinanceiro =
        Number.isFinite(yearParam) && Number.isFinite(monthParam) && monthParam >= 1 && monthParam <= 12
          ? await getSaldoFinanceiro(prisma, yearParam, monthParam, tenantId)
          : null;
      res.json({
        ...paginatedResponse(transactions, total, pageSize, skip),
        saldoFinanceiro,
      });
    } catch (error) {
      handleFinanceError(error, res);
    }
  }

  async createTransaction(req: Req, res: Res) {
    const user = req.user;
    const userId = user.id;
    const { accountId, categoryId, type, amount, description, date, status } = req.body;
    
    try {
      const prisma = await getPrisma();
      const tenantId = await requireLoggedTenant(req, res, prisma);
      if (!tenantId) return;
      const transaction = await prisma.transaction.create({
        data: {
          tenantId,
          userId,
          accountId,
          categoryId,
          type,
          amount,
          description,
          date,
          status
        }
      });

      const modifier = type === 'income' ? 1 : -1;
      await prisma.account.update({
        where: { id: accountId },
        data: {
          balance: {
            increment: Number(amount) * modifier
          }
        }
      });
      await refreshSaldosFinanceiros(prisma, tenantId);

      res.status(201).json(transaction);
    } catch (error) {
      handleFinanceError(error, res);
    }
  }

  async updateTransaction(req: Req, res: Res) {
    const { id } = req.params;
    const { accountId, categoryId, type, amount, description, date, status } = req.body;

    try {
      const prisma = await getPrisma();
      const tenantId = await requireLoggedTenant(req, res, prisma);
      if (!tenantId) return;
      
      const oldTransaction = await prisma.transaction.findUnique({
        where: { id: Number(id) }
      });

      if (!oldTransaction) {
        return res.status(404).json({ error: 'Transaction not found' });
      }

      const transaction = await prisma.transaction.update({
        where: { id: Number(id) },
        data: {
          accountId,
          categoryId,
          type,
          amount,
          description,
          date,
          status
        }
      });

      if (oldTransaction.accountId === accountId) {
        const oldModifier = oldTransaction.type === 'income' ? 1 : -1;
        const newModifier = type === 'income' ? 1 : -1;
        const diff = (Number(amount) * newModifier) - (Number(oldTransaction.amount) * oldModifier);
        
        await prisma.account.update({
          where: { id: accountId },
          data: { balance: { increment: diff } }
        });
      }
      await refreshSaldosFinanceiros(prisma, tenantId);

      res.json(transaction);
    } catch (error) {
      handleFinanceError(error, res);
    }
  }

  async deleteTransaction(req: Req, res: Res) {
    const { id } = req.params;

    try {
      const prisma = await getPrisma();
      const tenantId = await requireLoggedTenant(req, res, prisma);
      if (!tenantId) return;
      const transaction = await prisma.transaction.findUnique({
        where: { id: Number(id) }
      });

      if (!transaction) {
        return res.status(404).json({ error: 'Transaction not found' });
      }

      await prisma.transaction.delete({
        where: { id: Number(id) }
      });

      const modifier = transaction.type === 'income' ? -1 : 1;
      await prisma.account.update({
        where: { id: transaction.accountId },
        data: {
          balance: {
            increment: Number(transaction.amount) * modifier
          }
        }
      });
      await refreshSaldosFinanceiros(prisma, tenantId);

      res.json({ message: 'Transaction deleted' });
    } catch (error) {
      handleFinanceError(error, res);
    }
  }
}
