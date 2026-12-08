import type { PDFDocument } from 'pdf-lib';
import { PdfError } from './model';

export async function embedLocalImage(document: PDFDocument, file: File) {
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
    return jpeg ? await document.embedJpg(buffer) : await document.embedPng(buffer);
  } finally {
    bitmap.close();
    if (canvas) canvas.width = canvas.height = 0;
  }
}
