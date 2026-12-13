import { createAcademicWritingPdf, type AcademicWritingPdfInput } from '../lib/academicWritingPdf';
self.addEventListener('message', async (event: MessageEvent<AcademicWritingPdfInput>) => {
  try { const result = await createAcademicWritingPdf(event.data); self.postMessage(result, { transfer: [result.bytes] }); }
  catch (error) { self.postMessage({ error: error instanceof Error ? error.message : 'The writing review PDF could not be prepared.' }); }
});
