import { prepareWordReviewArchive } from './boundedWordArchive';

export type WordReadStage = 'Checking Word archive' | 'Loading Word reader' | 'Reading Word paragraphs';

/** Worker-side reader. It never writes or replaces the original uploaded file. */
export async function readWordTextDirect(buffer: ArrayBuffer, progress?: (stage: WordReadStage) => void): Promise<string> {
  progress?.('Checking Word archive');
  const checkedBuffer = prepareWordReviewArchive(buffer);
  progress?.('Loading Word reader');
  let mammoth: typeof import('mammoth');
  try { mammoth = await import('mammoth'); }
  catch { throw new Error('The Word reader could not load. Reconnect, keep any unsaved text, and reload before trying again. Your file has not been changed.'); }
  progress?.('Reading Word paragraphs');
  const result = await mammoth.extractRawText({ arrayBuffer: checkedBuffer }).catch(() => {
    throw new Error('This Word document could not be read. Save a fresh copy as DOCX, or choose a text-based PDF or TXT file.');
  });
  return result.value;
}
