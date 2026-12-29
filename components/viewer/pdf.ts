/** Loaded once, when there's a PDF to show. The "legacy" build also works in browsers a few years old. */
const load = async () => {
  const pdf = await import('pdfjs-dist/legacy/build/pdf.mjs');
  // It expects the first part to be there already.
  const viewer = await import('pdfjs-dist/legacy/web/pdf_viewer.mjs');
  pdf.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).toString();
  const worker = new pdf.PDFWorker();
  return {
    ...pdf,
    viewer,
    // The files come from scripts/pdf-files.mts.
    open: (bytes: Uint8Array) => pdf.getDocument({
      // It takes the bytes away with it, so it gets its own.
      data: bytes.slice(), worker, cMapUrl: '/pdf/cmaps/', cMapPacked: true, standardFontDataUrl: '/pdf/standard_fonts/', wasmUrl: '/pdf/wasm/',
    }),
  };
};

let loaded: ReturnType<typeof load> | undefined;
export const loadPdf = () => (loaded ??= load().catch((err) => { loaded = undefined; throw err; }));
