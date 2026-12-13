import { createTextReviewPdf, type TextReviewPdfInput } from '../lib/originalityTextPdf';

self.addEventListener('message', async (event: MessageEvent<TextReviewPdfInput>) => {
  try {
    const result = await createTextReviewPdf(event.data, pages => self.postMessage({ pages }));
    self.postMessage({ bytes: result.bytes.buffer }, { transfer: [result.bytes.buffer] });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'The text review PDF could not be prepared.' });
  }
});
