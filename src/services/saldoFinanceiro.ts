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

export async function getSaldoFinanceiro(
  prisma: any,
  userId: string,
  ano: number,
  mes: number,
  tenantId = 1
): Promise<SaldoFinanceiroView> {
  const transactions = await prisma.transaction.findMany({
    where: { userId: String(userId) },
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

  const requestedIndex = monthIndex(ano, mes);
  const now = new Date();
  const currentIndex = monthIndex(now.getFullYear(), now.getMonth() + 1);
  const startIndex = firstIndex === null ? requestedIndex : Math.min(firstIndex, requestedIndex);
  const endIndex = Math.max(lastIndex ?? requestedIndex, requestedIndex, currentIndex);

  let saldoAnterior = 0;
  let requested: SaldoFinanceiroView | null = null;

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
      where: { userId_ano_mes: { userId: String(userId), ano: competence.ano, mes: competence.mes } },
      update: {
        totalEntradas: row.totalEntradas,
        totalSaidas: row.totalSaidas,
        saldoAnterior: row.saldoAnterior,
        saldo: row.saldo,
      },
      create: {
        tenantId,
        userId: String(userId),
        ano: row.ano,
        mes: row.mes,
        totalEntradas: row.totalEntradas,
        totalSaidas: row.totalSaidas,
        saldoAnterior: row.saldoAnterior,
        saldo: row.saldo,
      },
    });

    if (index === requestedIndex) requested = row;
    saldoAnterior = saldo;
  }

  return (
    requested || {
      ano,
      mes,
      totalEntradas: 0,
      totalSaidas: 0,
      saldoAnterior: 0,
      saldo: 0,
    }
  );
}

export async function refreshSaldosFinanceiros(prisma: any, userId: string, tenantId = 1): Promise<void> {
  const now = new Date();
  await getSaldoFinanceiro(prisma, userId, now.getFullYear(), now.getMonth() + 1, tenantId);
}
