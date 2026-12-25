type PdfMake = {
  addFonts(fonts: unknown): void;
  createPdf(definition: unknown): { getBuffer(): Promise<Buffer> };
};

let pdfmakePromise: Promise<PdfMake> | null = null;

async function getPdfMake(): Promise<PdfMake> {
  if (!pdfmakePromise) {
    pdfmakePromise = Promise.all([import('pdfmake'), import('pdfmake/fonts/Roboto.js')]).then(
      ([pdfmakeModule, robotoModule]) => {
        const pdfmake = ((pdfmakeModule as { default?: PdfMake }).default || pdfmakeModule) as PdfMake;
        const roboto = (robotoModule as { default?: unknown }).default || robotoModule;
        pdfmake.addFonts(roboto);
        return pdfmake;
      }
    );
  }
  return pdfmakePromise;
}

export type ExtratoPdfInput = {
  tenant: string;
  periodo: string;
  conta: string;
  geradoEm: string;
  saldoAnterior: string;
  totalEntradas: string;
  totalSaidas: string;
  saldoFinal: string;
  items: Array<{
    data: string;
    descricao: string;
    conta: string;
    categoria: string;
    tipo: string;
    entrada: string;
    saida: string;
    saldo: string;
  }>;
};

function cell(text: string, options: Record<string, unknown> = {}) {
  return { text, fontSize: 8, margin: [2, 3, 2, 3], ...options };
}

export async function renderExtratoPdf(input: ExtratoPdfInput): Promise<Buffer> {
  const pdfmake = await getPdfMake();

  const body = [
    [
      cell('Data', { bold: true }),
      cell('Descrição', { bold: true }),
      cell('Conta', { bold: true }),
      cell('Categoria', { bold: true }),
      cell('Tipo', { bold: true }),
      cell('Entrada', { bold: true, alignment: 'right' }),
      cell('Saída', { bold: true, alignment: 'right' }),
      cell('Saldo', { bold: true, alignment: 'right' }),
    ],
    ...(input.items.length
      ? input.items.map((item) => [
          cell(item.data),
          cell(item.descricao),
          cell(item.conta),
          cell(item.categoria),
          cell(item.tipo),
          cell(item.entrada, { alignment: 'right' }),
          cell(item.saida, { alignment: 'right' }),
          cell(item.saldo, { alignment: 'right' }),
        ])
      : [[{ text: 'Nenhuma transação no período.', colSpan: 8, italics: true, margin: [2, 6, 2, 6] }, {}, {}, {}, {}, {}, {}, {}]]),
  ];

  const definition = {
    pageSize: 'A4',
    pageOrientation: 'landscape',
    pageMargins: [28, 36, 28, 36],
    defaultStyle: { font: 'Roboto', fontSize: 9 },
    footer: (currentPage: number, pageCount: number) => ({
      margin: [28, 0, 28, 16],
      columns: [
        { text: `Gerado em ${input.geradoEm}`, fontSize: 8, color: '#475569' },
        { text: `Página ${currentPage} de ${pageCount}`, alignment: 'right', fontSize: 8, color: '#475569' },
      ],
    }),
    content: [
      { text: 'Extrato financeiro', style: 'title' },
      { text: `Tenant: ${input.tenant}`, margin: [0, 8, 0, 0] },
      {
        columns: [
          { text: `Período: ${input.periodo}` },
          { text: `Conta: ${input.conta}`, alignment: 'right' },
        ],
        margin: [0, 2, 0, 0],
      },
      { text: `Saldo anterior: ${input.saldoAnterior}`, bold: true, margin: [0, 2, 0, 10] },
      {
        table: {
          headerRows: 1,
          widths: [58, '*', 80, 80, 48, 62, 62, 62],
          body,
        },
        layout: {
          fillColor: (rowIndex: number) => (rowIndex === 0 ? '#e2e8f0' : rowIndex % 2 === 0 ? '#f8fafc' : null),
          hLineColor: () => '#cbd5e1',
          vLineColor: () => '#cbd5e1',
        },
      },
      {
        margin: [0, 12, 0, 0],
        columns: [
          { text: `Lançamentos: ${input.items.length}` },
          { text: `Entradas: ${input.totalEntradas}`, alignment: 'center' },
          { text: `Saídas: ${input.totalSaidas}`, alignment: 'center' },
          { text: `Saldo final: ${input.saldoFinal}`, alignment: 'right', bold: true },
        ],
      },
    ],
    styles: {
      title: { fontSize: 16, bold: true, alignment: 'center' },
    },
  };

  return pdfmake.createPdf(definition).getBuffer();
}
