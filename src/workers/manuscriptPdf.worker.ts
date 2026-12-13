import { renderManuscriptPdf } from '../lib/manuscriptPdfRuntime';

self.onmessage = async event => {
  try {
    const result = await renderManuscriptPdf(event.data.model, event.data.fonts, message => self.postMessage({ type: 'progress', message }));
    self.postMessage({ type: 'complete', result });
  } catch (error) {
    self.postMessage({ type: 'error', message: error instanceof Error ? error.message : 'The PDF could not be prepared. Your saved manuscript is unchanged.' });
  }
};
