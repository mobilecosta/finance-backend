declare module 'pdfmake' {
  const pdfmake: {
    addFonts(fonts: unknown): void;
    createPdf(definition: unknown): { getBuffer(): Promise<Buffer> };
  };
  export default pdfmake;
}

declare module 'pdfmake/fonts/Roboto' {
  const roboto: unknown;
  export default roboto;
}

declare module 'pdfmake/fonts/Roboto.js' {
  const roboto: unknown;
  export default roboto;
}
