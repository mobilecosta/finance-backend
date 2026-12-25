import { renderExtratoPdf } from './pdfReport.js';

const MONTHS = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const STATUS_LABEL: Record<string, string> = {
  completed: 'Concluído',
  pending: 'Pendente',
  cancelled: 'Cancelado',
};

export type ExtratoItem = {
  data: string;
  descricao: string;
  conta: string;
  categoria: string;
  tipo: string;
  status: string;
  entrada: string;
  saida: string;
  saldo: string;
};

export type ExtratoFinanceiro = {
  reportName: string;
  generator: 'pdfmake';
  periodo: string;
  tenant: string;
  conta: string;
  saldoAnterior: string;
  totalEntradas: string;
  totalSaidas: string;
  saldoFinal: string;
  quantidade: number;
  items: ExtratoItem[];
  fileName: string;
  pdfBase64: string;
};

function money(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatDate(value: string): string {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return String(value || '');
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function periodLabel(year: number, month: number | null): string {
  if (month) return `${MONTHS[month - 1]}/${year}`;
  return String(year);
}

function inPeriod(date: string, year: number, month: number | null): boolean {
  const prefix = month ? `${year}-${String(month).padStart(2, '0')}` : String(year);
  return String(date || '').startsWith(prefix);
}

function beforePeriod(date: string, year: number, month: number | null): boolean {
  const value = String(date || '');
  if (month) return value < `${year}-${String(month).padStart(2, '0')}-01`;
  return value < `${year}-01-01`;
}

function signedAmount(type: string, amount: number): number {
  return type === 'income' ? amount : -amount;
}

export async function generateExtratoFinanceiro(
  prisma: any,
  tenantId: number,
  year: number,
  month: number | null,
  accountId: number | null,
  renderPdf: typeof renderExtratoPdf = renderExtratoPdf
): Promise<ExtratoFinanceiro> {
  const tenant = await prisma.tenant.findUnique({
    where: { tenantId },
    select: { name: true },
  });

  let accountName = 'Todas as contas';
  if (accountId) {
    const account = await prisma.account.findFirst({
      where: { id: accountId, tenantId },
      select: { name: true },
    });
    if (!account) {
      throw Object.assign(new Error('Conta não encontrada para o tenant do usuário.'), { status: 404 });
    }
    accountName = account.name;
  }

  const transactions = await prisma.transaction.findMany({
    where: {
      tenantId,
      ...(accountId ? { accountId } : {}),
    },
    include: { account: true, category: true },
    orderBy: [{ date: 'asc' }, { id: 'asc' }],
  });

  let saldo = 0;
  for (const transaction of transactions) {
    if (beforePeriod(String(transaction.date || ''), year, month)) {
      saldo += signedAmount(String(transaction.type), Number(transaction.amount || 0));
    }
  }
  const saldoAnterior = saldo;

  let totalEntradas = 0;
  let totalSaidas = 0;
  const items: ExtratoItem[] = [];

  for (const transaction of transactions) {
    if (!inPeriod(String(transaction.date || ''), year, month)) continue;
    const amount = Number(transaction.amount || 0);
    const income = transaction.type === 'income';
    if (income) totalEntradas += amount;
    else totalSaidas += amount;
    saldo += signedAmount(String(transaction.type), amount);
    items.push({
      data: formatDate(String(transaction.date || '')),
      descricao: String(transaction.description || 'Sem descrição'),
      conta: String(transaction.account?.name || ''),
      categoria: String(transaction.category?.name || ''),
      tipo: income ? 'Entrada' : 'Saída',
      status: STATUS_LABEL[String(transaction.status)] || String(transaction.status || ''),
      entrada: income ? money(amount) : '',
      saida: income ? '' : money(amount),
      saldo: money(saldo),
    });
  }

  const periodo = periodLabel(year, month);
  const tenantName = tenant?.name || `Tenant ${tenantId}`;
  const geradoEm = new Date().toLocaleString('pt-BR');
  const pdf = await renderPdf({
    tenant: tenantName,
    periodo,
    conta: accountName,
    geradoEm,
    saldoAnterior: money(saldoAnterior),
    totalEntradas: money(totalEntradas),
    totalSaidas: money(totalSaidas),
    saldoFinal: money(saldo),
    items,
  });

  const monthSuffix = month ? `-${String(month).padStart(2, '0')}` : '';
  return {
    reportName: 'ExtratoFinanceiro',
    generator: 'pdfmake',
    periodo,
    tenant: tenantName,
    conta: accountName,
    saldoAnterior: money(saldoAnterior),
    totalEntradas: money(totalEntradas),
    totalSaidas: money(totalSaidas),
    saldoFinal: money(saldo),
    quantidade: items.length,
    items,
    fileName: `extrato-financeiro-${year}${monthSuffix}.pdf`,
    pdfBase64: pdf.toString('base64'),
  };
}
