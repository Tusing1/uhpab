import { readWordTextDirect } from '../lib/wordReviewText';

const version = 'bounded-word-reader-worker-1';
self.addEventListener('message', async (event: MessageEvent<{ version: string; buffer: ArrayBuffer }>) => {
  try {
    if (event.data?.version !== version || !(event.data.buffer instanceof ArrayBuffer)) throw new Error('The local Word read request is invalid.');
    const text = await readWordTextDirect(event.data.buffer, stage => self.postMessage({ version, kind: 'progress', stage }));
    self.postMessage({ version, kind: 'complete', text });
  } catch (error) {
    self.postMessage({ version, kind: 'error', message: error instanceof Error ? error.message : 'The Word reader could not finish.' });
  }
});
