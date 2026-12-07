export type EditTool = 'reorder' | 'delete' | 'rotate';
export type Tool = 'merge' | 'split' | 'toImages' | 'fromImages' | EditTool | 'preview';
export type ImageFormat = 'png' | 'jpeg';
export type Dpi = 72 | 150 | 300 | 600;
export type Page = { index: number; rotation: number; deleted: boolean };
export type Output = { name: string; blob: Blob };

export type WorkerJob =
  | { kind: 'merge' | 'fromImages'; files: File[] }
  | { kind: 'split'; file: File; ranges: string }
  | { kind: 'edit'; file: File; pages: Page[] }
  | { kind: 'zip'; name: string; entries: Output[] };

export class PdfError extends Error {
  constructor(public readonly code: string) {
    super(code);
  }
}

export function parseRanges(value: string, pageCount: number): number[][] {
  if (!value.trim()) throw new PdfError('range');
  return value.split(',').map((part) => {
    const match = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(part);
    if (!match) throw new PdfError('range');
    const start = Number(match[1]);
    const end = Number(match[2] ?? match[1]);
    if (start < 1 || end < start || end > pageCount) throw new PdfError('range');
    return Array.from({ length: end - start + 1 }, (_, position) => start + position - 1);
  });
}

export function baseName(name: string) {
  return name.replace(/\.[^.]+$/, '') || 'document';
}

export function errorCode(error: unknown) {
  if (error instanceof PdfError) return error.code;
  if (error instanceof Error) {
    if (error.name === 'AbortError') return 'cancelled';
    if (error.name === 'PasswordException' || /encrypted/i.test(error.message)) return 'password';
    if (error.name === 'InvalidPDFException' || /parse|PDF header|invalid PDF/i.test(error.message)) return 'invalidPdf';
  }
  return 'processing';
}
