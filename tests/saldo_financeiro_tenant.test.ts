import { recomposeSaldosFinanceiros } from '../src/services/saldoFinanceiro.js';

type Tx = { tenantId: number; date: string; type: string; amount: number };
type Saldo = {
  id: number;
  tenantId: number;
  ano: number;
  mes: number;
  totalEntradas: number;
  totalSaidas: number;
  saldoAnterior: number;
  saldo: number;
};

function fakePrisma(transactions: Tx[]) {
  const saldos: Saldo[] = [];
  let nextId = 1;

  return {
    saldos,
    transaction: {
      findMany: async ({ where }: { where: { tenantId: number } }) =>
        transactions.filter((row) => row.tenantId === where.tenantId),
    },
    saldoFinanceiro: {
      upsert: async ({ where, update, create }: any) => {
        const key = where.tenantId_ano_mes;
        const existing = saldos.find(
          (row) => row.tenantId === key.tenantId && row.ano === key.ano && row.mes === key.mes,
        );
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        const row = { id: nextId++, ...create };
        saldos.push(row);
        return row;
      },
      findMany: async ({ where }: { where: { tenantId: number } }) =>
        saldos.filter((row) => row.tenantId === where.tenantId),
      deleteMany: async ({ where }: { where: { id: { in: number[] } } }) => {
        for (const id of where.id.in) {
          const index = saldos.findIndex((row) => row.id === id);
          if (index >= 0) saldos.splice(index, 1);
        }
      },
    },
  };
}

describe('saldos financeiros por tenant', () => {
  it('recompõe somente as transações do tenant informado', async () => {
    const prisma = fakePrisma([
      { tenantId: 1, date: '2026-01-05', type: 'income', amount: 100 },
      { tenantId: 2, date: '2026-01-05', type: 'income', amount: 900 },
      { tenantId: 2, date: '2026-01-12', type: 'expense', amount: 40 },
    ]);

    const result = await recomposeSaldosFinanceiros(prisma, 2);
    const janeiro = result.saldos.find((row) => row.ano === 2026 && row.mes === 1);

    expect(janeiro).toMatchObject({
      totalEntradas: 900,
      totalSaidas: 40,
      saldo: 860,
    });
    expect(prisma.saldos.every((row) => row.tenantId === 2)).toBe(true);
    expect(prisma.saldos.some((row) => row.totalEntradas === 100)).toBe(false);
  });
});
