import { Check, ChevronLeft, ChevronRight, CloudUpload, Download, FileText, FolderOpen, LoaderCircle,
  RotateCcw, RotateCw, Trash2, Undo2, X, ZoomIn } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { errorCode, parseRanges, toggleRangePage, type Dpi, type ImageFormat, type Output, type Page, type Tool, type WorkerJob } from '../pdf/model';
import { exportImages, openPdf } from '../pdf/render';
import { runJob } from '../pdf/worker-client';
import { arrayMove, MoveButtons, SortableGroup, SortableItem } from './sortable';
import { ImageThumbnail, PdfThumbnail, PreviewDialog } from './thumbnails';
import { initialSigningSettings, SignatureSettings, type SigningSettings } from './signature-settings';
import { Button, buttonVariants } from './ui/button';

type FileEntry = { id: string; file: File };
const imageTypes = 'image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif,.png,.jpg,.jpeg,.webp,.gif,.bmp,.avif';
const imageExtensions = /\.(png|jpe?g|webp|gif|bmp|avif)$/i;
const resolutions: Dpi[] = [72, 150, 300, 600];
const chunkSize = 48;

export function Workbench({ tool }: { tool: Tool }) {
  const { t, i18n } = useTranslation();
  const multi = tool === 'merge' || tool === 'fromImages';
  const images = tool === 'fromImages';
  const selectable = tool === 'split' || tool === 'toImages';
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [pdf, setPdf] = useState<PDFDocumentProxy>();
  const [pages, setPages] = useState<Page[]>([]);
  const [result, setResult] = useState<Output>();
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [progress, setProgress] = useState<number>();
  const [format, setFormat] = useState<ImageFormat>('png');
  const [dpi, setDpi] = useState<Dpi>(150);
  const [ranges, setRanges] = useState('');
  const [combineSplit, setCombineSplit] = useState(false);
  const [signing, setSigning] = useState(initialSigningSettings);
  const [loading, setLoading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState<Page>();
  const [chunk, setChunk] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const job = useRef<AbortController>(null);
  const nesting = useRef(0);
  const active = progress !== undefined;
  const single = multi ? undefined : files[0]?.file;
  const selection = useMemo(() => {
    if (!selectable || !pdf) return;
    try {
      const groups = ranges.trim() ? parseRanges(ranges, pdf.numPages) : [];
      return { groups, indices: new Set(groups.flat()) };
    } catch {
      return;
    }
  }, [pdf, ranges, selectable]);

  useEffect(() => () => job.current?.abort(), []);

  useEffect(() => {
    if (!single) return;
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    void openPdf(single, signal).then((document) => {
      if (signal.aborted) return;
      setPdf(document);
      setPages(Array.from({ length: document.numPages }, (_, index) => ({ index, rotation: 0, deleted: false })));
    }).catch((reason: unknown) => {
      if (!signal.aborted) setError(errorCode(reason));
    }).finally(() => {
      if (!signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [single]);

  useEffect(() => {
    if (!result) {
      setUrl('');
      return;
    }
    const objectUrl = URL.createObjectURL(result.blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [result]);

  function invalidate() {
    setError('');
    setResult(undefined);
  }

  function updateRanges(next: string) {
    invalidate();
    setRanges(next);
  }

  function selectPage(index: number) {
    if (!selection || active) return;
    updateRanges(toggleRangePage(selection.groups, index));
  }

  function resetDocument() {
    setPdf(undefined);
    setPages([]);
    setRanges('');
    setSigning(initialSigningSettings);
    setPreview(undefined);
    setChunk(0);
    setLoading(false);
  }

  function addFiles(selected: FileList | File[]) {
    if (active || !selected.length) return;
    if (!multi && selected.length > 1) {
      setError('oneFile');
      return;
    }
    const items = Array.from(selected);
    const valid = items.filter((file) => images
      ? imageTypes.split(',').includes(file.type) || imageExtensions.test(file.name)
      : file.type === 'application/pdf' || /\.pdf$/i.test(file.name));
    if (valid.length) {
      invalidate();
      const entries = valid.map((file) => ({ id: crypto.randomUUID(), file }));
      if (multi) setFiles((existing) => [...existing, ...entries]);
      else {
        resetDocument();
        setFiles(entries);
      }
    }
    if (valid.length !== items.length) setError('fileType');
  }

  function removeFile(id: string) {
    invalidate();
    if (!multi) resetDocument();
    setFiles((existing) => existing.filter((entry) => entry.id !== id));
  }

  function moveFiles(from: number, to: number) {
    if (active || from < 0 || to < 0 || to >= files.length) return;
    invalidate();
    setFiles((existing) => arrayMove(existing, from, to));
  }

  function movePages(from: number, to: number) {
    if (active || from < 0 || to < 0 || to >= pages.length) return;
    invalidate();
    setPages((existing) => arrayMove(existing, from, to));
  }

  function changePage(index: number, update: (page: Page) => Page) {
    invalidate();
    setPages((existing) => existing.map((page) => page.index === index ? update(page) : page));
  }

  async function process() {
    if (job.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    job.current = controller;
    invalidate();
    setProgress(0);
    const report = (value: number) => { if (!signal.aborted) setProgress(Math.round(value * 100)); };
    try {
      let output: Output;
      if (tool === 'toImages' && single && pdf) {
        output = await exportImages(pdf, single, { format, dpi, ranges }, signal, report);
      } else {
        let request: WorkerJob;
        if (tool === 'merge' || tool === 'fromImages') {
          request = { kind: tool, files: files.map(({ file }) => file) };
        } else if (tool === 'split' && single && pdf) {
          parseRanges(ranges, pdf.numPages);
          request = { kind: 'split', file: single, ranges, combine: combineSplit };
        } else if (tool === 'sign' && single && pdf) {
          request = {
            kind: 'sign', file: single,
            image: signing.image && { file: signing.image, index: signing.page - 1, position: signing.position, placement: signing.placement },
            certificate: signing.certificate && { file: signing.certificate, password: signing.password },
          };
          setSigning((current) => ({ ...current, password: '' }));
        } else if (single && pdf) {
          request = { kind: 'edit', file: single, pages };
        } else {
          return;
        }
        output = await runJob(request, signal, report);
      }
      signal.throwIfAborted();
      setResult(output);
    } catch (reason) {
      if (job.current === controller) setError(signal.aborted ? 'cancelled' : errorCode(reason));
    } finally {
      if (job.current === controller) {
        job.current = null;
        setProgress(undefined);
      }
    }
  }

  function onDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    nesting.current = 0;
    setDragging(false);
    addFiles(event.dataTransfer.files);
  }

  const canRun = tool === 'merge' ? files.length >= 2 : multi ? files.length > 0
    : Boolean(pdf && (tool !== 'sign' || signing.certificate || signing.image));
  const shown = pages.slice(chunk * chunkSize, (chunk + 1) * chunkSize);
  const pageIds = shown.map((page) => String(page.index));
  const fileSort = multi && files.length > 1;

  return <section className="workbench" aria-label={t('workspace')}
    onDragEnter={(event) => {
      if (!event.dataTransfer.types.includes('Files')) return;
      event.preventDefault();
      nesting.current++;
      if (!active) setDragging(true);
    }}
    onDragOver={(event) => { if (event.dataTransfer.types.includes('Files')) event.preventDefault(); }}
    onDragLeave={() => { if (--nesting.current <= 0) { nesting.current = 0; setDragging(false); } }}
    onDrop={onDrop}>
    <input ref={input} type="file" className="sr-only" tabIndex={-1} aria-label={t('pick')} disabled={active}
      accept={images ? imageTypes : 'application/pdf,.pdf'} multiple={multi} onChange={(event) => {
        if (event.currentTarget.files) addFiles(event.currentTarget.files);
        event.currentTarget.value = '';
      }} />

    {!files.length ? <div className={`drop-zone ${dragging ? 'dragging' : ''}`}>
      <div className="upload-icon"><CloudUpload size={31} strokeWidth={1.65} /></div>
      <h2>{t(dragging ? 'dropActive' : 'drop')}</h2>
      <p>{t('or')}</p>
      <Button onClick={() => input.current?.click()}><FolderOpen size={18} />{t('pick')}</Button>
      <span className="type-hint"><FileText size={14} />{t(images ? 'imageHint' : 'pdfHint')}</span>
    </div> : <div className={`file-workspace ${dragging ? 'dragging' : ''}`}>
      <div className="section-head">
        <div><h2>{t('files')}</h2>{fileSort && <p>{t('orderHint')}</p>}</div>
        <Button variant="outline" size="small" disabled={active} onClick={() => input.current?.click()}>
          <FolderOpen size={16} />{t(multi ? 'add' : 'replace')}
        </Button>
      </div>
      <SortableGroup ids={files.map(({ id }) => id)} onMove={moveFiles}>
        <ul className="file-list">{files.map(({ id, file }, position) => <SortableItem key={id} id={id}
          name={file.name} disabled={!fileSort || active} className="file-row">
          {(handle) => <>
            {handle}
            <div className="file-thumb">
              {images ? <ImageThumbnail file={file} /> : multi ? <PdfThumbnail file={file} />
                : pdf ? <PdfThumbnail document={pdf} /> : <FileText size={21} />}
            </div>
            <div className="file-info"><strong>{file.name}</strong><small>
              {new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1, style: 'unit',
                unit: file.size >= 1048576 ? 'megabyte' : 'kilobyte' })
                .format(file.size / (file.size >= 1048576 ? 1048576 : 1024))}
              {!multi && pdf && ` · ${t('pageCount', { count: pdf.numPages })}`}
            </small></div>
            {fileSort && !active && <MoveButtons index={position} length={files.length} name={file.name} onMove={moveFiles} />}
            <Button variant="ghost" size="icon" aria-label={t('remove', { name: file.name })} disabled={active}
              onClick={() => removeFile(id)}><X size={17} /></Button>
          </>}
        </SortableItem>)}</ul>
      </SortableGroup>

      {loading && <p className="loading-line" role="status"><LoaderCircle size={17} className="spin" />{t('loading')}</p>}
      {pdf && selectable && <div className="settings">
        <label htmlFor="ranges">{t('ranges')}</label>
        <input id="ranges" value={ranges} placeholder="1-3, 5" disabled={active} aria-describedby="range-hint"
          aria-invalid={!selection} onChange={(event) => updateRanges(event.target.value)} />
        <p id="range-hint">{t(tool === 'split' ? 'rangeHint' : 'imageRangeHint')}</p>
      </div>}
      {pdf && tool === 'split' && <div className="settings">
        <label htmlFor="split-output">{t('splitOutput')}</label>
        <select id="split-output" value={combineSplit ? 'single' : 'separate'} disabled={active} aria-describedby="split-output-hint"
          onChange={(event) => { invalidate(); setCombineSplit(event.target.value === 'single'); }}>
          <option value="separate">{t('splitSeparate')}</option>
          <option value="single">{t('splitSingle')}</option>
        </select>
        <p id="split-output-hint">{t(combineSplit ? 'splitSingleHint' : 'splitSeparateHint')}</p>
      </div>}
      {pdf && tool === 'toImages' && <div className="settings settings-row">
        <label>{t('format')}<select value={format} disabled={active}
          onChange={(event) => { invalidate(); setFormat(event.target.value as ImageFormat); }}>
          <option value="png">PNG</option><option value="jpeg">JPEG</option>
        </select></label>
        <label>{t('dpi')}<select value={dpi} disabled={active}
          onChange={(event) => { invalidate(); setDpi(Number(event.target.value) as Dpi); }}>
          {resolutions.map((resolution) => <option value={resolution} key={resolution}>{resolution} DPI</option>)}
        </select></label>
      </div>}
      {pdf && tool === 'sign' && <SignatureSettings settings={signing} document={pdf} disabled={active}
        onChange={(update: Partial<SigningSettings>) => { invalidate(); setSigning((current) => ({ ...current, ...update })); }} />}
      {tool !== 'preview' && <div className="process-row">
        <Button onClick={() => void process()} disabled={!canRun || active}>{t(`tool.${tool}.action`)}</Button>
        {active && <Button variant="outline" onClick={() => job.current?.abort()}>{t('cancel')}</Button>}
      </div>}
      {active && <div className="progress-panel" role="status">
        <span>{t('processing')} {progress}%</span><progress aria-label={t('processing')} max={100} value={progress} />
      </div>}
      {error && <p className={error === 'cancelled' ? 'notice' : 'error'} role={error === 'cancelled' ? 'status' : 'alert'}>{t(`errors.${error}`)}</p>}
      {result && url && <div className="result" role="status">
        <Check size={22} />
        <div><strong>{t('ready')}</strong><small>{result.name}</small></div>
        <a className={buttonVariants({ variant: 'default', size: 'small' })} href={url} download={result.name}>
          <Download size={17} />{t('download')}
        </a>
      </div>}

      {pdf && <div className="page-section">
        <div className="section-head">
          <div>
            <h2>{t('pages')}</h2>
            {tool === 'reorder' && <p>{t('pageOrderHint')}</p>}
            {selectable && <p>{t(selection ? 'pageSelectHint' : 'fixRangeToSelect')}</p>}
          </div>
          <div className="page-actions">
            {selectable && ranges.trim() && <div className="page-selection-summary">
              {selection && <span role="status">{t('selectedPages', { count: selection.indices.size })}</span>}
              <Button variant="outline" size="small" disabled={active} onClick={() => updateRanges('')}>{t('clearSelection')}</Button>
            </div>}
            {pages.length > chunkSize && <div className="pagination">
              <Button variant="ghost" size="icon" disabled={chunk === 0} aria-label={t('previous', { name: t('pages') })}
                onClick={() => setChunk(chunk - 1)}><ChevronLeft size={16} /></Button>
              <span>{chunk * chunkSize + 1}–{Math.min((chunk + 1) * chunkSize, pages.length)} / {pages.length}</span>
              <Button variant="ghost" size="icon" disabled={(chunk + 1) * chunkSize >= pages.length}
                aria-label={t('next', { name: t('pages') })} onClick={() => setChunk(chunk + 1)}><ChevronRight size={16} /></Button>
            </div>}
          </div>
        </div>
        <SortableGroup ids={pageIds} onMove={(from, to) => movePages(from + chunk * chunkSize, to + chunk * chunkSize)}>
          <ul className="page-grid">{shown.map((page, localPosition) => {
            const position = localPosition + chunk * chunkSize;
            const name = t('page', { number: page.index + 1 });
            const selected = selection?.indices.has(page.index) ?? false;
            return <SortableItem key={page.index} id={String(page.index)} name={name} disabled={tool !== 'reorder' || active}
              className={`page-card ${page.deleted ? 'page-deleted' : ''} ${selected ? 'page-selected' : ''}`}>
              {(handle) => <>
                <div className="page-image-wrap">
                  <button type="button" className="page-image" aria-label={t(selectable ? 'selectPage' : 'zoom', { name })}
                    aria-pressed={selectable ? selected : undefined} disabled={selectable && (!selection || active)}
                    onClick={() => selectable ? selectPage(page.index) : setPreview(page)}>
                    <PdfThumbnail document={pdf} index={page.index} rotation={page.rotation} />
                    {selectable ? <span className="page-selection-mark" aria-hidden="true">{selected && <Check size={14} strokeWidth={3} />}</span>
                      : <ZoomIn className="zoom-icon" size={16} />}
                  </button>
                  {selectable && <Button variant="outline" size="icon" className="page-zoom-button" aria-label={t('zoom', { name })}
                    title={t('zoom', { name })} onClick={() => setPreview(page)}><ZoomIn size={16} /></Button>}
                </div>
                <div className="page-label">{name}{page.deleted && <small>{t('deleted')}</small>}</div>
                <div className="page-controls">
                  {handle}
                  {tool === 'reorder' && !active && <MoveButtons index={position} name={name} length={pages.length} onMove={movePages} />}
                  {tool === 'rotate' && [-90, 90].map((delta) => <Button key={delta} variant="ghost" size="icon" disabled={active}
                    aria-label={t(delta < 0 ? 'rotateLeft' : 'rotateRight', { name })}
                    onClick={() => changePage(page.index, (item) => ({ ...item, rotation: (item.rotation + delta + 360) % 360 }))}>
                    {delta < 0 ? <RotateCcw size={16} /> : <RotateCw size={16} />}
                  </Button>)}
                  {tool === 'delete' && <Button variant="ghost" size="icon" disabled={active}
                    aria-label={t(page.deleted ? 'restore' : 'deletePage', { name })}
                    onClick={() => changePage(page.index, (item) => ({ ...item, deleted: !item.deleted }))}>
                    {page.deleted ? <Undo2 size={16} /> : <Trash2 size={16} />}
                  </Button>}
                </div>
              </>}
            </SortableItem>;
          })}</ul>
        </SortableGroup>
      </div>}
      {preview && pdf && <PreviewDialog document={pdf} index={preview.index} rotation={preview.rotation} onClose={() => setPreview(undefined)} />}
    </div>}
    {!files.length && error && <p className="error" role="alert">{t(`errors.${error}`)}</p>}
  </section>;
}
