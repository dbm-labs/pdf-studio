import type { Dpi, ImageFormat } from './model';

export async function setImageDensity(blob: Blob, format: ImageFormat, dpi: Dpi) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (format === 'jpeg') {
    const jfif = new Uint8Array([255, 224, 0, 16, 74, 70, 73, 70, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0]);
    const view = new DataView(jfif.buffer);
    view.setUint16(12, dpi);
    view.setUint16(14, dpi);
    const existing = bytes[2] === 255 && bytes[3] === 224
      && String.fromCharCode(...bytes.subarray(6, 11)) === 'JFIF\0';
    const next = existing ? 4 + new DataView(bytes.buffer).getUint16(4) : 2;
    return new Blob([bytes.subarray(0, 2), jfif, bytes.subarray(next)], { type: 'image/jpeg' });
  }

  const density = new Uint8Array([0, 0, 0, 9, 112, 72, 89, 115, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0]);
  const densityView = new DataView(density.buffer);
  const pixelsPerMeter = Math.round(dpi / 0.0254);
  densityView.setUint32(8, pixelsPerMeter);
  densityView.setUint32(12, pixelsPerMeter);
  let checksum = 0xffffffff;
  for (const byte of density.subarray(4, 17)) {
    checksum ^= byte;
    for (let bit = 0; bit < 8; bit++) checksum = (checksum >>> 1) ^ ((checksum & 1) ? 0xedb88320 : 0);
  }
  densityView.setUint32(17, checksum ^ 0xffffffff);
  const view = new DataView(bytes.buffer);
  const parts = [bytes.subarray(0, 33), density];
  // Replace any existing pHYs chunk written by the browser.
  for (let offset = 33; offset + 12 <= bytes.length;) {
    const next = offset + view.getUint32(offset) + 12;
    if (String.fromCharCode(...bytes.subarray(offset + 4, offset + 8)) !== 'pHYs') {
      parts.push(bytes.subarray(offset, next));
    }
    offset = next;
  }
  return new Blob(parts, { type: 'image/png' });
}
