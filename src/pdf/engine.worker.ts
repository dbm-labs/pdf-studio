import { processJob } from './engine';
import { errorCode, type WorkerJob } from './model';

self.onmessage = async (event: MessageEvent<WorkerJob>) => {
  try {
    const output = await processJob(event.data, (value) => self.postMessage({ type: 'progress', value }));
    self.postMessage({ type: 'complete', output });
  } catch (error) {
    self.postMessage({ type: 'error', code: errorCode(error) });
  }
};
