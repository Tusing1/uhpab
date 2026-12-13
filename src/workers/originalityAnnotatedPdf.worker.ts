import { createAnnotatedOriginalityPdf, type AnnotatedPdfInput } from '../lib/originalityAnnotatedPdf';

const host = self as unknown as { addEventListener(type: 'message', listener: (event: MessageEvent<AnnotatedPdfInput>) => void): void;
  postMessage(message: unknown, transfer?: Transferable[]): void };
host.addEventListener('message', async event => {
  try {
    const result = await createAnnotatedOriginalityPdf(event.data, progress => host.postMessage({ progress }));
    host.postMessage({ bytes: result.bytes.buffer, manifest: result.manifest }, [result.bytes.buffer as ArrayBuffer]);
  } catch (error) {
    host.postMessage({ error: error instanceof Error ? error.message : 'The annotated PDF could not be prepared. The original is unchanged.' });
  }
});
