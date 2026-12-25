declare module 'pdfmake' {
  class PdfPrinter {
    constructor(fonts: Record<string, Record<string, string>>);
    createPdfKitDocument(definition: unknown): NodeJS.ReadableStream & { end(): void };
  }
  export = PdfPrinter;
}
