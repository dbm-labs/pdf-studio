export type EditTool = 'reorder' | 'delete' | 'rotate';
export type Tool = 'merge' | 'split' | 'toImages' | 'fromImages' | EditTool | 'preview' | 'sign';
export type ImageFormat = 'png' | 'jpeg';
export type Dpi = 72 | 150 | 300 | 600;
export type Page = { index: number; rotation: number; deleted: boolean };
export type Output = { name: string; blob: Blob };
export type SignaturePosition = 'bottomRight' | 'bottomLeft' | 'topRight' | 'topLeft';
export type SignatureRect = { x: number; y: number; width: number; height: number };
export type SignatureImage = { file: File; index: number; position: SignaturePosition; placement?: SignatureRect };
export type SigningCertificate = { file: File; password: string };

export type WorkerJob =
  | { kind: 'merge' | 'fromImages'; files: File[] }
  | { kind: 'split'; file: File; ranges: string; combine?: boolean }
  | { kind: 'edit'; file: File; pages: Page[] }
  | { kind: 'sign'; file: File; image?: SignatureImage; certificate?: SigningCertificate }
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

export function toggleRangePage(groups: number[][], index: number): string {
  const included = groups.some((group) => group.includes(index));
  const updated = included ? groups.flatMap((group) => {
    const position = group.indexOf(index);
    if (position === -1) return [group];
    // Keep the remaining contiguous parts of the original range separate.
    return [group.slice(0, position), group.slice(position + 1)].filter((part) => part.length > 0);
  }) : [...groups, [index]];

  return updated.map((group) => {
    const first = group[0] + 1;
    return group.length === 1 ? String(first) : `${first}-${group[group.length - 1] + 1}`;
  }).join(', ');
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
