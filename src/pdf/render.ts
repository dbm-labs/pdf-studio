import type { PDFDocumentProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { baseName, parseRanges, PdfError, type Dpi, type ImageFormat, type Output } from './model';
import { setImageDensity } from './image-density';
import { runJob } from './worker-client';

const assets = new URL(import.meta.env.BASE_URL + 'pdf-assets/', location.origin).href;

export async function openPdf(file: File, signal: AbortSignal) {
  signal.throwIfAborted();
  const [{ getDocument, GlobalWorkerOptions }, data] = await Promise.all([
    import('pdfjs-dist'),
    file.arrayBuffer(),
  ]);
  signal.throwIfAborted();
  GlobalWorkerOptions.workerSrc = workerUrl;
  const task = getDocument({
    data,
    cMapUrl: assets + 'cmaps/',
    cMapPacked: true,
    standardFontDataUrl: assets + 'standard_fonts/',
    wasmUrl: assets + 'wasm/',
    iccUrl: assets + 'iccs/',
  });
  const close = () => { void task.destroy().catch(() => {}); };
  signal.addEventListener('abort', close, { once: true });
  try {
    return await task.promise;
  } catch (error) {
    close();
    signal.removeEventListener('abort', close);
    signal.throwIfAborted();
    throw error;
  }
}

export async function paintPage(
  document: PDFDocumentProxy, index: number, canvas: HTMLCanvasElement,
  sizing: { dpi: Dpi } | { width: number; height: number },
  signal: AbortSignal, rotation = 0,
) {
  signal.throwIfAborted();
  const page = await document.getPage(index + 1);
  try {
    signal.throwIfAborted();
    const angle = (page.rotate + rotation) % 360;
    const original = page.getViewport({ scale: 1, rotation: angle });
    const scale = 'dpi' in sizing ? sizing.dpi / 72 : Math.min(sizing.width / original.width, sizing.height / original.height);
    const viewport = page.getViewport({ scale, rotation: angle });
    canvas.width = Math.max(1, Math.ceil(viewport.width));
    canvas.height = Math.max(1, Math.ceil(viewport.height));
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new PdfError('canvas');
    const rendering = page.render({ canvas, canvasContext: context, viewport, background: '#ffffff' });
    const cancel = () => rendering.cancel();
    signal.addEventListener('abort', cancel, { once: true });
    try {
      await rendering.promise;
    } finally {
      signal.removeEventListener('abort', cancel);
    }
  } finally {
    page.cleanup();
  }
}

export async function exportImages(
  document: PDFDocumentProxy, file: File, { format, dpi, ranges }: { format: ImageFormat; dpi: Dpi; ranges: string },
  signal: AbortSignal, progress: (value: number) => void,
): Promise<Output> {
  const indices = ranges.trim()
    ? [...new Set(parseRanges(ranges, document.numPages).flat())]
    : Array.from({ length: document.numPages }, (_, index) => index);
  const canvas = window.document.createElement('canvas');
  const entries: Output[] = [];
  const name = baseName(file.name);
  const ext = format === 'jpeg' ? 'jpg' : 'png';
  try {
    for (const [position, index] of indices.entries()) {
      await paintPage(document, index, canvas, { dpi }, signal);
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((image) => image ? resolve(image) : reject(new PdfError('canvas')), `image/${format}`, 0.94);
      });
      canvas.width = canvas.height = 0;
      signal.throwIfAborted();
      entries.push({
        name: `${name}-page-${String(index + 1).padStart(String(document.numPages).length, '0')}.${ext}`,
        blob: await setImageDensity(blob, format, dpi),
      });
      progress(0.9 * (position + 1) / indices.length);
    }
  } finally {
    canvas.width = canvas.height = 0;
  }
  if (entries.length === 1) return entries[0];
  return runJob({ kind: 'zip', name: `${name}-${format}.zip`, entries }, signal, (value) => progress(0.9 + 0.1 * value));
}
