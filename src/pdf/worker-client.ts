import { PdfError, type Output, type WorkerJob } from './model';

type Reply =
  | { type: 'progress'; value: number }
  | { type: 'complete'; output: Output }
  | { type: 'error'; code: string };

export async function runJob(job: WorkerJob, signal: AbortSignal, progress: (value: number) => void): Promise<Output> {
  signal.throwIfAborted();
  const worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });
  let abort: () => void = () => {};
  try {
    return await new Promise<Output>((resolve, reject) => {
      abort = () => reject(signal.reason);
      signal.addEventListener('abort', abort, { once: true });
      worker.onerror = () => reject(new PdfError('processing'));
      worker.onmessage = ({ data }: MessageEvent<Reply>) => {
        if (data.type === 'progress') progress(data.value);
        if (data.type === 'complete') resolve(data.output);
        if (data.type === 'error') reject(new PdfError(data.code));
      };
      worker.postMessage(job);
    });
  } finally {
    worker.terminate();
    signal.removeEventListener('abort', abort);
  }
}
