import { generateExtratoFinanceiro } from '../src/services/extratoFinanceiro.js';

const renderPdf = async () => Buffer.from('%PDF-1.4 mock extract');

function fakePrisma() {
  return {
    tenant: {
      findUnique: async () => ({ name: 'Tenant Demo' }),
    },
    account: {
      findFirst: async ({ where }: { where: { id: number; tenantId: number } }) =>
        where.id === 7 && where.tenantId === 2 ? { name: 'Conta Demo' } : null,
    },
    transaction: {
      findMany: async ({ where }: { where: { tenantId: number; accountId?: number } }) => {
        const rows = [
          {
            id: 1,
            tenantId: 1,
            accountId: 1,
            date: '2026-01-10',
            type: 'income',
            amount: 900,
            description: 'Outro tenant',
            status: 'completed',
            account: { name: 'Outra' },
            category: { name: 'Receita' },
          },
          {
            id: 2,
            tenantId: 2,
            accountId: 7,
            date: '2025-12-20',
            type: 'income',
            amount: 200,
            description: 'Saldo inicial',
            status: 'completed',
            account: { name: 'Conta Demo' },
            category: { name: 'Receita' },
          },
          {
            id: 3,
            tenantId: 2,
            accountId: 7,
            date: '2026-01-05',
            type: 'income',
            amount: 150,
            description: 'Serviço prestado',
            status: 'completed',
            account: { name: 'Conta Demo' },
            category: { name: 'Receita' },
          },
          {
            id: 4,
            tenantId: 2,
            accountId: 7,
            date: '2026-01-18',
            type: 'expense',
            amount: 40,
            description: 'Material',
            status: 'completed',
            account: { name: 'Conta Demo' },
            category: { name: 'Despesa' },
          },
          {
            id: 5,
            tenantId: 2,
            accountId: 8,
            date: '2026-01-20',
            type: 'expense',
            amount: 10,
            description: 'Outra conta',
            status: 'completed',
            account: { name: 'Caixa' },
            category: { name: 'Despesa' },
          },
        ];
        return rows.filter(
          (row) => row.tenantId === where.tenantId && (where.accountId == null || row.accountId === where.accountId)
        );
      },
    },
  };
}

describe('extrato financeiro com pdfmake', () => {
  it('monta o extrato só com as transações do tenant e da competência', async () => {
    const extrato = await generateExtratoFinanceiro(fakePrisma(), 2, 2026, 1, null, renderPdf);

    expect(extrato.generator).toBe('pdfmake');
    expect(extrato.quantidade).toBe(3);
    expect(extrato.items.map((item) => item.descricao)).toEqual([
      'Serviço prestado',
      'Material',
      'Outra conta',
    ]);
    expect(extrato.saldoAnterior).toContain('200,00');
    expect(extrato.saldoFinal).toContain('300,00');
    expect(extrato.fileName).toBe('extrato-financeiro-2026-01.pdf');

    const pdf = Buffer.from(extrato.pdfBase64, 'base64');
    expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
  });
});
