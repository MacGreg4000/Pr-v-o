declare module 'pdfmake/build/pdfmake.js' {
  const pdfMake: { addVirtualFileSystem(files: unknown): void; createPdf(definition: unknown): { getBlob(): Promise<Blob> } };
  export default pdfMake;
}
declare module 'pdfmake/build/vfs_fonts.js' { const files: unknown; export default files; }
