declare module 'pdfmake/build/pdfmake.js' {
  const pdfMake: { addVirtualFileSystem(files: unknown): void; addFonts(fonts: unknown): void; createPdf(definition: unknown): { getBlob(): Promise<Blob> } };
  export default pdfMake;
}
declare module 'pdfmake/build/vfs_fonts.js' { const files: unknown; export default files; }
declare module '*.woff?inline' { const dataUrl: string; export default dataUrl; }
