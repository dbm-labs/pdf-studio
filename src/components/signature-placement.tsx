import { MoveDiagonal2 } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { SignaturePosition, SignatureRect } from '../pdf/model';
import { paintPage } from '../pdf/render';
import { defaultSignatureRect } from '../pdf/signature-placement';

type Size = { width: number; height: number };
type Action = 'move' | 'resize';
type Gesture = {
  action: Action; pointer: number; x: number; y: number; page: Size; rect: SignatureRect;
};
const arrows: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
};

function moveRect(rect: SignatureRect, x: number, y: number): SignatureRect {
  return { ...rect, x: Math.min(1 - rect.width, Math.max(0, rect.x + x)), y: Math.min(1 - rect.height, Math.max(0, rect.y + y)) };
}

function resizeRect(rect: SignatureRect, requested: number): SignatureRect {
  const max = Math.min((1 - rect.x) / rect.width, (1 - rect.y) / rect.height);
  const min = Math.min(max, 0.02 / Math.max(rect.width, rect.height));
  const scale = Math.min(max, Math.max(min, requested));
  return { ...rect, width: rect.width * scale, height: rect.height * scale };
}

export function SignaturePlacement({ document, index, file, position, placement, disabled, onChange }: {
  document: PDFDocumentProxy; index: number; file: File; position: SignaturePosition;
  placement?: SignatureRect; disabled: boolean; onChange: (rect: SignatureRect) => void;
}) {
  const { t } = useTranslation();
  const board = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const gesture = useRef<Gesture>(null);
  const [pageSize, setPageSize] = useState<Size>();
  const [image, setImage] = useState<(Size & { url: string })>();
  const [previewError, setPreviewError] = useState(false);
  const [imageError, setImageError] = useState(false);
  const rect = pageSize && image && (placement ?? defaultSignatureRect(pageSize, image, position));

  useEffect(() => {
    const surface = canvas.current!;
    const controller = new AbortController();
    const { signal } = controller;
    void (async () => {
      try {
        const page = await document.getPage(index + 1);
        const { width, height } = page.getViewport({ scale: 1 });
        await paintPage(document, index, surface, { width: 1100, height: 1400 }, signal);
        if (!signal.aborted) setPageSize({ width, height });
      } catch {
        if (!signal.aborted) setPreviewError(true);
      }
    })();
    return () => controller.abort();
  }, [document, index]);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const preview = new Image();
    setImage(undefined);
    setImageError(false);
    preview.onload = () => setImage({ url, width: preview.naturalWidth, height: preview.naturalHeight });
    preview.onerror = () => setImageError(true);
    preview.src = url;
    return () => {
      preview.onload = null;
      preview.onerror = null;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  function start(event: PointerEvent<HTMLButtonElement>, action: Action) {
    if (!rect || disabled || event.button !== 0 || gesture.current) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    const { width, height } = board.current!.getBoundingClientRect();
    gesture.current = { action, pointer: event.pointerId, x: event.clientX, y: event.clientY, page: { width, height }, rect };
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const drag = gesture.current;
    if (disabled || !drag || drag.pointer !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (drag.action === 'move') {
      onChange(moveRect(drag.rect, dx / drag.page.width, dy / drag.page.height));
      return;
    }
    const width = drag.rect.width * drag.page.width;
    const height = drag.rect.height * drag.page.height;
    onChange(resizeRect(drag.rect, 1 + (dx * width + dy * height) / (width ** 2 + height ** 2)));
  }

  function end(event: PointerEvent<HTMLButtonElement>) {
    if (gesture.current?.pointer === event.pointerId) gesture.current = null;
  }

  function keyboard(event: KeyboardEvent<HTMLButtonElement>, action: Action) {
    const vector = arrows[event.key];
    if (!rect || disabled || !vector) return;
    event.preventDefault();
    const [x, y] = vector;
    const step = event.shiftKey ? 0.05 : 0.01;
    onChange(action === 'move' ? moveRect(rect, x * step, y * step) : resizeRect(rect, 1 + (x + y) * step * 4));
  }

  return <section className="signature-placement" aria-labelledby="signature-preview-title">
    <h2 id="signature-preview-title">{t('signaturePreview')}</h2>
    <p id="signature-placement-hint">{t('signaturePlacementHint')}</p>
    {(previewError || imageError) && <p className="error" role="alert">{t(previewError ? 'noPreview' : 'errors.invalidImage')}</p>}
    {!pageSize && !previewError && <p role="status">{t('loading')}</p>}
    <div className="signature-preview-area" hidden={!pageSize}>
      <div className="signature-page-preview" ref={board} style={{
        aspectRatio: pageSize ? `${pageSize.width} / ${pageSize.height}` : undefined,
        width: pageSize ? Math.min(500, 660 * pageSize.width / pageSize.height) : undefined,
      }}>
        <canvas ref={canvas} aria-hidden="true" />
        {rect && image && <div className="signature-overlay" style={{
          left: `${rect.x * 100}%`, top: `${rect.y * 100}%`,
          width: `${rect.width * 100}%`, height: `${rect.height * 100}%`,
        }}>
          <button type="button" className="signature-move" disabled={disabled} aria-label={t('signatureMove')}
            aria-describedby="signature-placement-hint" onPointerDown={(event) => start(event, 'move')}
            onPointerMove={move} onLostPointerCapture={end} onKeyDown={(event) => keyboard(event, 'move')}>
            <img src={image.url} alt="" draggable={false} />
          </button>
          <button type="button" className="signature-resize" disabled={disabled} aria-label={t('signatureResize')}
            title={t('signatureResize')} aria-describedby="signature-placement-hint" onPointerDown={(event) => start(event, 'resize')}
            onPointerMove={move} onLostPointerCapture={end} onKeyDown={(event) => keyboard(event, 'resize')}>
            <MoveDiagonal2 size={15} />
          </button>
        </div>}
      </div>
    </div>
  </section>;
}
