import { degrees, PDFDict, PDFName, PDFNull, PDFString, type PDFDocument } from 'pdf-lib';
import { embedLocalImage } from './images';
import { PdfError, type SignatureImage, type WorkerJob } from './model';
import { defaultSignatureRect } from './signature-placement';

const byteRange = PDFName.of('ByteRange');
const contents = PDFName.of('Contents');
const value = PDFName.of('V');
const signatureType = PDFName.of('Sig');

function hasSignature(document: PDFDocument) {
  return document.context.enumerateIndirectObjects().some(([, object]) =>
    object instanceof PDFDict && object.has(byteRange) && object.has(contents),
  ) || document.catalog.getAcroForm()?.getAllFields().some(([field]) => {
    const signature = field.dict.get(value);
    return field.getInheritableAttribute(PDFName.of('FT')) === signatureType
      && signature !== undefined && signature !== PDFNull;
  });
}

async function stampImage(document: PDFDocument, signature: SignatureImage) {
  const page = document.getPages()[signature.index];
  if (!page) throw new PdfError('range');
  const image = await embedLocalImage(document, signature.file);
  const media = page.getMediaBox();
  const crop = page.getCropBox();
  // PDF.js displays the intersection of the CropBox and MediaBox.
  const cropX = Math.max(media.x, crop.x);
  const cropY = Math.max(media.y, crop.y);
  const cropWidth = Math.min(media.x + media.width, crop.x + crop.width) - cropX;
  const cropHeight = Math.min(media.y + media.height, crop.y + crop.height) - cropY;
  const visible = cropWidth > 0 && cropHeight > 0 ? { x: cropX, y: cropY, width: cropWidth, height: cropHeight } : media;
  const angle = ((page.getRotation().angle % 360) + 360) % 360;
  const sideways = angle === 90 || angle === 270;
  const width = sideways ? visible.height : visible.width;
  const height = sideways ? visible.width : visible.height;
  const rect = signature.placement ?? defaultSignatureRect({ width, height }, image, signature.position);
  if (![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite)
    || rect.x < 0 || rect.y < 0 || rect.width <= 0 || rect.height <= 0
    || rect.x + rect.width > 1.000001 || rect.y + rect.height > 1.000001) throw new PdfError('signaturePlacement');
  const left = rect.x * width;
  const bottom = (1 - rect.y - rect.height) * height;
  // Map the displayed-page position to the unrotated PDF coordinate system.
  const [x, y] = angle === 90 ? [visible.width - bottom, left]
    : angle === 180 ? [visible.width - left, visible.height - bottom]
    : angle === 270 ? [bottom, visible.height - left] : [left, bottom];
  page.drawImage(image, {
    width: rect.width * width, height: rect.height * height,
    x: visible.x + x, y: visible.y + y, rotate: degrees(angle),
  });
}

export async function signDocument(
  document: PDFDocument, { image, certificate }: Extract<WorkerJob, { kind: 'sign' }>, progress: (value: number) => void,
): Promise<Uint8Array> {
  if (!image && !certificate) throw new PdfError('signatureRequired');
  if (hasSignature(document)) throw new PdfError('alreadySigned');
  if (image) await stampImage(document, image);
  progress(0.35);
  if (!certificate) return document.save();

  const [{ Buffer }, { pdflibAddPlaceholder }, { P12Signer }, { SignPdf }] = await Promise.all([
    import('buffer/'), import('@signpdf/placeholder-pdf-lib'), import('@signpdf/signer-p12'), import('@signpdf/signpdf'),
  ]);
  // The signing libraries use Buffer internally in the isolated worker.
  if (!('Buffer' in globalThis)) Object.assign(globalThis, { Buffer });
  const signingTime = new Date();
  pdflibAddPlaceholder({
    pdfDoc: document, name: '', reason: '', location: '', contactInfo: '', appName: 'PDF Studio',
    signingTime, signatureLength: Math.max(16384, 2 * (certificate.file.size + 4096)),
  });
  const fields = document.catalog.getAcroForm()?.Fields();
  const widget = fields?.lookup(fields.size() - 1, PDFDict);
  widget?.set(PDFName.of('T'), PDFString.of(`PDFStudioSignature-${crypto.randomUUID()}`));
  const unsigned = await document.save({ useObjectStreams: false });
  progress(0.65);

  class CertificateSigner extends P12Signer {
    override async sign(...args: Parameters<InstanceType<typeof P12Signer>['sign']>) {
      try {
        return await super.sign(...args);
      } catch {
        throw new PdfError('certificate');
      }
    }
  }
  const signer = new CertificateSigner(new Uint8Array(await certificate.file.arrayBuffer()), { passphrase: certificate.password });
  return new SignPdf().sign(unsigned, signer, signingTime);
}
