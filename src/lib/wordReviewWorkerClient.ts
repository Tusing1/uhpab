import type { WordReadStage } from './wordReviewText';

export const WORD_READ_WORKER_VERSION = 'bounded-word-reader-worker-1';
export const WORD_READ_TIMEOUT_MS = 90_000;
type ReadOptions = { signal?: AbortSignal; onProgress?: (stage: WordReadStage) => void };
type ReadWorker = Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror' | 'onmessageerror'>;
const stages: WordReadStage[] = ['Checking Word archive', 'Loading Word reader', 'Reading Word paragraphs'];
export const wordReadCancelled = () => new DOMException('Document reading cancelled. Your current text and original file are unchanged.', 'AbortError');

export function readWordTextInWorker(buffer: ArrayBuffer, options: ReadOptions = {},
  createWorker: () => ReadWorker = () => new Worker(new URL('../workers/wordReviewText.worker.ts', import.meta.url), { type: 'module' })): Promise<string> {
  if (options.signal?.aborted) return Promise.reject(wordReadCancelled());
  return new Promise((resolve, reject) => {
    let worker: ReadWorker;
    try { worker = createWorker(); }
    catch { reject(new Error('The Word reader could not start. Keep your current text and reload before trying again.')); return; }
    let settled = false;
    const finish = (error?: Error, text?: string) => {
      if (settled) return;
      settled = true; clearTimeout(deadline); options.signal?.removeEventListener('abort', abort);
      worker.onmessage = null; worker.onerror = null; worker.onmessageerror = null; worker.terminate();
      if (error) reject(error); else resolve(text!);
    };
    const abort = () => finish(wordReadCancelled());
    const deadline = setTimeout(() => finish(new Error('Word reading took too long and was stopped. Your current text is unchanged. Try a smaller chapter or a fresh DOCX copy.')), WORD_READ_TIMEOUT_MS);
    options.signal?.addEventListener('abort', abort, { once: true });
    worker.onerror = event => { event.preventDefault?.(); finish(new Error('The Word reader stopped unexpectedly. Your current text is unchanged. Reload before trying again.')); };
    worker.onmessageerror = () => finish(new Error('The Word reader could not return its result. Your current text is unchanged.'));
    worker.onmessage = event => {
      if (settled) return;
      const message = event.data;
      if (!message || message.version !== WORD_READ_WORKER_VERSION) { finish(new Error('The Word reader returned an unsupported response. Reload before trying again.')); return; }
      if (message.kind === 'progress' && stages.includes(message.stage)) {
        try { options.onProgress?.(message.stage); } catch { finish(new Error('Word reading feedback could not be updated. The reader was stopped.')); }
      } else if (message.kind === 'complete' && typeof message.text === 'string' && message.text.length <= 32_000_000) finish(undefined, message.text);
      else if (message.kind === 'error' && typeof message.message === 'string' && message.message.length <= 2000) finish(new Error(message.message));
      else finish(new Error('The Word reader returned an invalid response. No partial text was used.'));
    };
    if (options.signal?.aborted) { abort(); return; }
    try { worker.postMessage({ version: WORD_READ_WORKER_VERSION, buffer }, [buffer]); }
    catch { finish(new Error('The Word file could not be sent to the local reader. Your original file is unchanged.')); }
  });
}
