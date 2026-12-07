import { degrees, PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import { baseName, parseRanges, PdfError, type Output, type WorkerJob } from './model';

function pdfOutput(name: string, bytes: Uint8Array<ArrayBufferLike>): Output {
  return { name, blob: new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }) };
}

async function readPdf(file: File) {
  try {
    return await PDFDocument.load(await file.arrayBuffer());
  } catch (error) {
    if (error instanceof Error && /encrypted/i.test(error.message)) throw new PdfError('password');
    throw new PdfError('invalidPdf');
  }
}

async function zipOutputs(name: string, entries: Output[], progress: (value: number) => void): Promise<Output> {
  const zip = new JSZip();
  for (const entry of entries) zip.file(entry.name, await entry.blob.arrayBuffer());
  const bytes = await zip.generateAsync({ type: 'uint8array', streamFiles: true }, ({ percent }) => progress(percent / 100));
  return { name, blob: new Blob([new Uint8Array(bytes)], { type: 'application/zip' }) };
}

async function addImage(document: PDFDocument, file: File) {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new PdfError('invalidImage');
  }
  let canvas: OffscreenCanvas | undefined;
  try {
    canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d');
    if (!context) throw new PdfError('canvas');
    context.drawImage(bitmap, 0, 0);
    const jpeg = file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name);
    const normalized = await canvas.convertToBlob({ type: jpeg ? 'image/jpeg' : 'image/png', quality: 0.95 });
    const buffer = await normalized.arrayBuffer();
    const image = jpeg ? await document.embedJpg(buffer) : await document.embedPng(buffer);
    // One CSS pixel corresponds to 0.75 points, with a PDF page-size ceiling.
    const scale = Math.min(0.75, 14400 / Math.max(image.width, image.height));
    const width = image.width * scale;
    const height = image.height * scale;
    document.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
  } finally {
    bitmap.close();
    if (canvas) canvas.width = canvas.height = 0;
  }
}

export async function processJob(job: WorkerJob, progress: (value: number) => void): Promise<Output> {
  if (job.kind === 'zip') return zipOutputs(job.name, job.entries, progress);

  if (job.kind === 'merge' || job.kind === 'fromImages') {
    const document = await PDFDocument.create();
    for (const [position, file] of job.files.entries()) {
      if (job.kind === 'merge') {
        const source = await readPdf(file);
        const pages = await document.copyPages(source, source.getPageIndices());
        for (const page of pages) document.addPage(page);
      } else {
        await addImage(document, file);
      }
      progress(0.85 * (position + 1) / job.files.length);
    }
    if (!document.getPageCount()) throw new PdfError('emptyPages');
    return pdfOutput(job.kind === 'merge' ? 'merged.pdf' : 'images.pdf', await document.save());
  }

  if (job.kind !== 'split' && job.kind !== 'edit') throw new PdfError('processing');
  const source = await readPdf(job.file);
  const name = baseName(job.file.name);
  if (job.kind === 'split') {
    const ranges = parseRanges(job.ranges, source.getPageCount());
    const groups = job.combine ? [[...new Set(ranges.flat())]] : ranges;
    const entries: Output[] = [];
    for (const [position, indices] of groups.entries()) {
      const document = await PDFDocument.create();
      const pages = await document.copyPages(source, indices);
      for (const page of pages) document.addPage(page);
      const suffix = indices.length === 1 ? indices[0] + 1 : `${indices[0] + 1}-${indices.at(-1)! + 1}`;
      const filename = job.combine ? `${name}-selected-pages.pdf` : `${name}-${position + 1}-pages-${suffix}.pdf`;
      entries.push(pdfOutput(filename, await document.save()));
      progress(0.85 * (position + 1) / groups.length);
    }
    return entries.length === 1
      ? entries[0]
      : zipOutputs(`${name}-split.zip`, entries, (value) => progress(0.85 + value * 0.15));
  }

  const retained = job.pages.filter((page) => !page.deleted);
  if (!retained.length) throw new PdfError('emptyPages');
  const document = await PDFDocument.create();
  const pages = await document.copyPages(source, retained.map((page) => page.index));
  for (const [position, page] of pages.entries()) {
    page.setRotation(degrees((page.getRotation().angle + retained[position].rotation) % 360));
    document.addPage(page);
  }
  progress(0.85);
  return pdfOutput(`${name}-edited.pdf`, await document.save());
}
