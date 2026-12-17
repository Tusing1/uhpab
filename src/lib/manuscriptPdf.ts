import { manuscriptPdfModel, MANUSCRIPT_PDF_LIMITS } from './manuscriptPdfModel';
import type { ManuscriptPdfResult, ManuscriptFonts } from './manuscriptPdfRuntime';
import { currentManuscriptFonts } from './manuscriptPdfFonts';

export async function createManuscriptPdf(docx: Blob, title: string, onProgress?: (message: string) => void,
  onRendered?: (model:Awaited<ReturnType<typeof manuscriptPdfModel>>, result:ManuscriptPdfResult)=>void, chapterOnly=false): Promise<Blob> {
  onProgress?.(chapterOnly?'Reading the selected chapter...':'Reading the complete saved manuscript...');
  const model = await manuscriptPdfModel(docx, title, chapterOnly);
  const fonts: ManuscriptFonts = currentManuscriptFonts();
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../workers/manuscriptPdf.worker.ts', import.meta.url), { type: 'module' });
    let settled = false;
    const finish = (error?: Error, blob?: Blob) => { if (settled) return; settled = true; clearTimeout(timer); worker.terminate(); if (error) reject(error); else resolve(blob!); };
    const timer = setTimeout(() => finish(new Error('PDF preparation timed out. Your saved manuscript is unchanged. Try again or download Word.')), 120_000);
    worker.onerror = () => finish(new Error('The PDF renderer stopped. Your saved manuscript is unchanged.'));
    worker.onmessage = async event => {
      const data = event.data;
      if (data?.type === 'progress') onProgress?.(data.message);
      else if (data?.type === 'error') finish(new Error(data.message));
      else if (data?.type === 'complete') {
        const result = data.result as ManuscriptPdfResult;
        if (!(result?.blob instanceof Blob) || result.blob.type !== 'application/pdf' || result.blob.size > MANUSCRIPT_PDF_LIMITS.bytes || !Number.isSafeInteger(result.pages) || result.pages < 1 || result.pages > MANUSCRIPT_PDF_LIMITS.pages) finish(new Error('The PDF file could not be verified.'));
        else {
          try {
            const start = await result.blob.slice(0,5).text();
            const tail = await result.blob.slice(-1024).text();
            if (start !== '%PDF-' || !/%%EOF\s*$/.test(tail)) throw new Error('Incomplete PDF');
            onRendered?.(model,result);
            finish(undefined, result.blob);
          } catch { finish(new Error('The PDF appears incomplete. Try again or download the Word version.')); }
        }
      }
    };
    try { worker.postMessage({ model, fonts }); } catch { finish(new Error('The manuscript could not be sent to the PDF renderer.')); }
  });
}
