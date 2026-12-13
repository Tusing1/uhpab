import { capturePdfTablePage, captureWordTableHtml, DOCUMENT_TABLE_CAPTURE_VERSION, type DocumentTableCapture, type PositionedTableText } from './documentTableCapture';
import type { DocumentSection } from './documentSectionDetection';
import { prepareWordReviewArchive } from './boundedWordArchive';

export async function extractDocumentTables(file: File, progress?: (message: string) => void): Promise<DocumentTableCapture> {
  if (!file.size || file.size > 25 * 1024 * 1024) throw new Error('Choose a non-empty PDF or DOCX up to 25 MB.');
  const ext = file.name.split('.').at(-1)?.toLowerCase();
  if (ext !== 'pdf' && ext !== 'docx') throw new Error('Choose a PDF or Word DOCX file for column capture.');
  const bytes = await file.arrayBuffer();
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  const fileHash = [...new Uint8Array(hash)].map(value => value.toString(16).padStart(2, '0')).join('');
  const result: DocumentTableCapture = { version: DOCUMENT_TABLE_CAPTURE_VERSION, fileHash, sourceType: ext, pageCount: null, tables: [], unreadablePages: [], warnings: [] };
  if (ext === 'docx') {
    const checkedBytes = prepareWordReviewArchive(bytes);
    progress?.('Reading Word table cells...');
    const mammoth = await import('mammoth');
    const html = await mammoth.convertToHtml({ arrayBuffer: checkedBytes }, { externalFileAccess: false, includeEmbeddedStyleMap: false,
      convertImage: mammoth.images.imgElement(async () => ({ src: '' })) }).catch(() => { throw new Error('This Word document could not be read. Save a fresh DOCX copy and retry.'); });
    result.tables = captureWordTableHtml(html.value);
    if (html.messages.length) result.warnings.push('The Word converter reported compatibility warnings. Compare the captured cells with your original document.');
    result.warnings.push('Word table and cell positions are retained; Word page numbers are not available from this reader.');
  } else {
    progress?.('Opening PDF...');
    const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.mjs?url')]);
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    const task = pdfjs.getDocument({ data: bytes });
    try {
      const pdf = await task.promise.catch(() => { throw new Error('This PDF could not be opened. Use an unlocked, readable PDF copy.'); });
      if (pdf.numPages > 200) throw new Error('Review at most 200 PDF pages at once. Split a larger report into chapters.');
      result.pageCount = pdf.numPages;
      let section: DocumentSection | undefined;
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        progress?.(`Reading PDF page ${pageNumber} of ${pdf.numPages}...`);
        const page = await pdf.getPage(pageNumber);
        try {
          const viewport = page.getViewport({ scale: 1 }), content = await page.getTextContent();
          const items: PositionedTableText[] = content.items.flatMap(item => {
            if (!('str' in item) || !item.str.trim()) return [];
            const transform = pdfjs.Util.transform(viewport.transform, item.transform);
            return [{ text: item.str, x: transform[4], y: transform[5], width: item.width, height: Math.hypot(transform[2], transform[3]),
              upright: Math.abs(transform[1]) < .1 && Math.abs(transform[2]) < .1 && transform[0] > 0 && item.dir === 'ltr' }];
          });
          if (!items.length) result.unreadablePages.push(pageNumber);
          const captured = capturePdfTablePage(items, pageNumber, viewport.width, viewport.height, section);
          section = captured.lastSection;
          result.tables.push(...captured.tables);
          if (result.tables.length > 40) throw new Error('Review at most 40 tables at once. Split the report into chapters.');
        } finally { page.cleanup(); }
      }
    } finally { await task.destroy(); }
    if (result.unreadablePages.length) result.warnings.push('Some PDF pages have no readable text. They may be blank or image-only; their tables are not assessed and OCR has not been performed.');
  }
  progress?.('Checking captured columns...');
  return result;
}
