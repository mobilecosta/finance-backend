type MonthKey = { ano: number; mes: number };

export type SaldoFinanceiroView = {
  ano: number;
  mes: number;
  totalEntradas: number;
  totalSaidas: number;
  saldoAnterior: number;
  saldo: number;
};

function monthIndex(ano: number, mes: number): number {
  return ano * 12 + (mes - 1);
}

function fromMonthIndex(index: number): MonthKey {
  return { ano: Math.floor(index / 12), mes: (index % 12) + 1 };
}

function parseCompetence(date: unknown): MonthKey | null {
  const value = String(date || '');
  const match = value.match(/^(\d{4})-(\d{2})/);
  if (!match) return null;
  const ano = Number(match[1]);
  const mes = Number(match[2]);
  if (!Number.isFinite(ano) || mes < 1 || mes > 12) return null;
  return { ano, mes };
}

function toNumber(value: unknown): number {
  const amount = Number(value || 0);
  return Number.isFinite(amount) ? amount : 0;
}

export type RecomposicaoSaldos = {
  competencias: number;
  saldos: SaldoFinanceiroView[];
};

async function summarizeTransactions(prisma: any, tenantId: number): Promise<{
  totals: Map<number, { entradas: number; saidas: number }>;
  firstIndex: number | null;
  lastIndex: number | null;
}> {
  const transactions = await prisma.transaction.findMany({
    where: { tenantId },
    select: { date: true, type: true, amount: true },
  });

  const totals = new Map<number, { entradas: number; saidas: number }>();
  let firstIndex: number | null = null;
  let lastIndex: number | null = null;

  for (const transaction of transactions) {
    const competence = parseCompetence(transaction.date);
    if (!competence) continue;
    const index = monthIndex(competence.ano, competence.mes);
    const current = totals.get(index) || { entradas: 0, saidas: 0 };
    const amount = toNumber(transaction.amount);
    if (transaction.type === 'income') current.entradas += amount;
    else current.saidas += amount;
    totals.set(index, current);
    firstIndex = firstIndex === null ? index : Math.min(firstIndex, index);
    lastIndex = lastIndex === null ? index : Math.max(lastIndex, index);
  }

  return { totals, firstIndex, lastIndex };
}

export async function recomposeSaldosFinanceiros(
  prisma: any,
  tenantId: number
): Promise<RecomposicaoSaldos> {
  const { totals, firstIndex, lastIndex } = await summarizeTransactions(prisma, tenantId);
  const now = new Date();
  const currentIndex = monthIndex(now.getFullYear(), now.getMonth() + 1);
  const startIndex = firstIndex === null ? currentIndex : firstIndex;
  const endIndex = Math.max(lastIndex ?? currentIndex, currentIndex);

  const saldos: SaldoFinanceiroView[] = [];
  let saldoAnterior = 0;

  for (let index = startIndex; index <= endIndex; index++) {
    const competence = fromMonthIndex(index);
    const current = totals.get(index) || { entradas: 0, saidas: 0 };
    const saldo = saldoAnterior + current.entradas - current.saidas;
    const row: SaldoFinanceiroView = {
      ano: competence.ano,
      mes: competence.mes,
      totalEntradas: current.entradas,
      totalSaidas: current.saidas,
      saldoAnterior,
      saldo,
    };

    await prisma.saldoFinanceiro.upsert({
      where: { tenantId_ano_mes: { tenantId, ano: competence.ano, mes: competence.mes } },
      update: {
        totalEntradas: row.totalEntradas,
        totalSaidas: row.totalSaidas,
        saldoAnterior: row.saldoAnterior,
        saldo: row.saldo,
      },
      create: {
        tenantId,
        ano: row.ano,
        mes: row.mes,
        totalEntradas: row.totalEntradas,
        totalSaidas: row.totalSaidas,
        saldoAnterior: row.saldoAnterior,
        saldo: row.saldo,
      },
    });

    saldos.push(row);
    saldoAnterior = saldo;
  }

  const kept = new Set(saldos.map((row) => `${row.ano}-${row.mes}`));
  const existing = await prisma.saldoFinanceiro.findMany({
    where: { tenantId },
    select: { id: true, ano: true, mes: true },
  });
  const staleIds = existing
    .filter((row: { id: number; ano: number; mes: number }) => !kept.has(`${row.ano}-${row.mes}`))
    .map((row: { id: number }) => row.id);
  if (staleIds.length > 0) {
    await prisma.saldoFinanceiro.deleteMany({ where: { id: { in: staleIds } } });
  }

  return { competencias: saldos.length, saldos };
}

export async function getSaldoFinanceiro(
  prisma: any,
  ano: number,
  mes: number,
  tenantId: number
): Promise<SaldoFinanceiroView> {
  const { saldos } = await recomposeSaldosFinanceiros(prisma, tenantId);
  const requested = saldos.find((row) => row.ano === ano && row.mes === mes);
  if (requested) return requested;

  const previous = [...saldos]
    .reverse()
    .find((row) => monthIndex(row.ano, row.mes) < monthIndex(ano, mes));
  const saldoAnterior = previous?.saldo ?? 0;
  return {
    ano,
    mes,
    totalEntradas: 0,
    totalSaidas: 0,
    saldoAnterior,
    saldo: saldoAnterior,
  };
}

export async function refreshSaldosFinanceiros(prisma: any, tenantId: number): Promise<void> {
  await recomposeSaldosFinanceiros(prisma, tenantId);
}

export async function tenantIdForLoggedUser(prisma: any, userId: string): Promise<number | null> {
  const user = await prisma.user.findUnique({
    where: { openId: String(userId) },
    select: { tenantId: true },
  });
  return user?.tenantId ?? null;
}
