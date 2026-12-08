import { degrees, PDFDict, PDFName, PDFNull, PDFString, type PDFDocument } from 'pdf-lib';
import { embedLocalImage } from './images';
import { PdfError, type SignatureImage, type WorkerJob } from './model';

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
  const crop = page.getCropBox();
  const angle = ((page.getRotation().angle % 360) + 360) % 360;
  const sideways = angle === 90 || angle === 270;
  const width = sideways ? crop.height : crop.width;
  const height = sideways ? crop.width : crop.height;
  const size = image.scaleToFit(width * 0.3, height * 0.15);
  const margin = Math.min(width, height) * 0.05;
  const left = signature.position.endsWith('Left') ? margin : width - margin - size.width;
  const bottom = signature.position.startsWith('bottom') ? margin : height - margin - size.height;
  // Map the displayed-page position to the unrotated PDF coordinate system.
  const [x, y] = angle === 90 ? [crop.width - bottom, left]
    : angle === 180 ? [crop.width - left, crop.height - bottom]
    : angle === 270 ? [bottom, crop.height - left] : [left, bottom];
  page.drawImage(image, { ...size, x: crop.x + x, y: crop.y + y, rotate: degrees(angle) });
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
