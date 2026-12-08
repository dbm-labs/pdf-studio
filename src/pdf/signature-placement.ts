import type { SignaturePosition, SignatureRect } from './model';

type Size = { width: number; height: number };

export function defaultSignatureRect(page: Size, image: Size, position: SignaturePosition): SignatureRect {
  const scale = Math.min(page.width * 0.3 / image.width, page.height * 0.15 / image.height);
  const width = image.width * scale / page.width;
  const height = image.height * scale / page.height;
  const margin = Math.min(page.width, page.height) * 0.05;
  return {
    x: position.endsWith('Left') ? margin / page.width : 1 - margin / page.width - width,
    y: position.startsWith('top') ? margin / page.height : 1 - margin / page.height - height,
    width,
    height,
  };
}
