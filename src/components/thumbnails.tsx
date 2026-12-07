import { FileText, Image as ImageIcon, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { openPdf, paintPage } from '../pdf/render';
import { Button } from './ui/button';

type PdfThumb = { document?: PDFDocumentProxy; file?: File; index?: number; rotation?: number; large?: boolean };
let filePreviewQueue = Promise.resolve();

export function PdfThumbnail({ document: pdf, file, index = 0, rotation = 0, large = false }: PdfThumb) {
  const { t } = useTranslation();
  const host = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(large);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (large || !host.current) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: '140px' });
    observer.observe(host.current);
    return () => observer.disconnect();
  }, [large]);

  useEffect(() => {
    if (!visible || !host.current) return;
    const target = host.current;
    const controller = new AbortController();
    const { signal } = controller;
    const canvas = document.createElement('canvas');
    const dimensions = large ? { width: 1300, height: 1500 } : file
      ? { width: 90, height: 90 }
      : { width: 300, height: 310 };
    setFailed(false);
    const render = async () => {
      try {
        signal.throwIfAborted();
        const source = pdf ?? await openPdf(file!, signal);
        await paintPage(source, index, canvas, dimensions, signal, rotation);
        signal.throwIfAborted();
        target.append(canvas);
      } catch {
        if (!signal.aborted) setFailed(true);
      } finally {
        if (file) controller.abort();
        if (!canvas.isConnected) canvas.width = canvas.height = 0;
      }
    };
    if (file) filePreviewQueue = filePreviewQueue.then(render);
    else void render();
    return () => {
      controller.abort();
      if (canvas.parentNode) {
        canvas.remove();
        canvas.width = canvas.height = 0;
      }
    };
  }, [file, index, large, pdf, rotation, visible]);

  return <div className={`thumbnail ${large ? 'thumbnail-large' : ''}`} ref={host} title={failed ? t('noPreview') : undefined}>
    <FileText className="thumbnail-placeholder" aria-hidden="true" />
  </div>;
}

export function ImageThumbnail({ file }: { file: File }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const image = URL.createObjectURL(file);
    setUrl(image);
    return () => URL.revokeObjectURL(image);
  }, [file]);
  return <div className="thumbnail">
    <ImageIcon className="thumbnail-placeholder" aria-hidden="true" />
    {url && <img src={url} alt="" loading="lazy" onError={(event) => { event.currentTarget.hidden = true; }} />}
  </div>;
}

export function PreviewDialog({ document, index, rotation, onClose }: {
  document: PDFDocumentProxy; index: number; rotation: number; onClose: () => void;
}) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return <dialog ref={dialog} className="preview-dialog" onCancel={onClose} aria-labelledby="preview-title"
    onClick={(event) => { if (event.target === dialog.current) onClose(); }}>
    <div className="preview-content">
      <header>
        <h2 id="preview-title">{t('page', { number: index + 1 })}</h2>
        <Button variant="ghost" size="icon" aria-label={t('close')} onClick={onClose}><X size={20} /></Button>
      </header>
      <PdfThumbnail document={document} index={index} rotation={rotation} large />
    </div>
  </dialog>;
}
