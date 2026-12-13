import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import type { ExtractedPdfPage, PdfPoint, PdfQuad } from './documentPageAnchors';
import type { PdfAnnotationPlan, ResolvedPdfRange } from './originalityPdfAnnotations';
import './originalityPdfText.css';

export const checkPdfReviewAbort = (signal: AbortSignal) => {
  if (signal.aborted) throw new DOMException('PDF review cancelled.', 'AbortError');
};

export async function openOriginalityPdf(file: File, expectedHash: string, signal?: AbortSignal) {
  if (signal) checkPdfReviewAbort(signal);
  const bytes = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  if (signal) checkPdfReviewAbort(signal);
  if (hash !== expectedHash) throw new Error('This PDF is not the file used for the comparison. Upload and compare the original again.');
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data: bytes });
  const cancel = () => { void task.destroy(); };
  signal?.addEventListener('abort', cancel, { once: true });
  try {
    const pdf = await task.promise;
    if (signal) checkPdfReviewAbort(signal);
    if (pdf.numPages > 500) throw new Error('The PDF exceeds the local 500-page review limit.');
    return { task, pdf };
  } catch (error) { await task.destroy(); throw error; }
  finally { signal?.removeEventListener('abort', cancel); }
}

export async function drawOriginalityPdfPage(page: PDFPageProxy, canvas: HTMLCanvasElement, signal: AbortSignal) {
  checkPdfReviewAbort(signal);
  const base = page.getViewport({ scale: 1 });
  if (!Number.isFinite(base.width) || !Number.isFinite(base.height) || Math.max(base.width, base.height) > 20000) throw new Error('The physical PDF page is too large for this review.');
  const scale = Math.min(1.7, Math.sqrt(8_000_000 / (base.width * base.height)));
  if (!Number.isFinite(scale) || scale <= 0 || base.width <= 0 || base.height <= 0) throw new Error('Unsupported PDF page dimensions.');
  const viewport = page.getViewport({ scale });
  canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
  const task = page.render({ canvas, viewport });
  const cancel = () => task.cancel();
  signal.addEventListener('abort', cancel, { once: true });
  try { await task.promise; checkPdfReviewAbort(signal); return viewport; }
  finally { signal.removeEventListener('abort', cancel); }
}

/** Measure PDF.js's laid-out text, never apportion a run by character count. */
export async function measureOriginalityPdfRanges(page: PDFPageProxy, metadata: ExtractedPdfPage, plan: PdfAnnotationPlan, signal: AbortSignal): Promise<ResolvedPdfRange[]> {
  checkPdfReviewAbort(signal);
  const fragments = [...new Map(plan.marks.filter(mark => mark.pageNumber === metadata.pageNumber)
    .map(mark => [`${mark.start}:${mark.end}`, mark])).values()].sort((a, b) => a.start - b.start || a.end - b.end);
  if (!fragments.length) return [];
  const pdfjs = await import('pdfjs-dist');
  const content = await page.getTextContent();
  const container = document.createElement('div');
  container.className = 'originality-pdf-text-measure';
  container.setAttribute('aria-hidden', 'true');
  const viewport = page.getViewport({ scale: 1, rotation: 0 });
  container.style.setProperty('--total-scale-factor', String(page.userUnit));
  document.body.append(container);
  const layer = new pdfjs.TextLayer({ textContentSource: content, container, viewport });
  const cancel = () => layer.cancel();
  signal.addEventListener('abort', cancel, { once: true });
  container.style.width = `${viewport.width}px`; container.style.height = `${viewport.height}px`;
  try {
    await layer.render();
    await document.fonts.ready;
    checkPdfReviewAbort(signal);
    const divs = layer.textDivs.filter((_, index) => layer.textContentItemsStr[index] !== '');
    if (divs.length !== metadata.spans.length) return [];
    const box = container.getBoundingClientRect();
    const result: ResolvedPdfRange[] = [];
    let cursor = 0;
    for (const fragment of fragments) {
      checkPdfReviewAbort(signal);
      while (cursor < metadata.spans.length && metadata.spans[cursor].end <= fragment.start) cursor++;
      const anchor = metadata.spans[cursor], div = divs[cursor];
      if (!anchor || !div || anchor.start > fragment.start || anchor.end < fragment.end || div.textContent !== anchor.text || anchor.direction === 'ttb') continue;
      const angle = Number.parseFloat(div.style.getPropertyValue('--rotate')) || 0;
      if (Math.abs(angle / 90 - Math.round(angle / 90)) > 0.001) continue;
      const node = div.firstChild;
      if (!node || node.nodeType !== Node.TEXT_NODE) continue;
      const range = document.createRange();
      range.setStart(node, fragment.start - anchor.start); range.setEnd(node, fragment.end - anchor.start);
      const rects = Array.from(range.getClientRects());
      if (rects.length !== 1 || rects[0].width <= 0 || rects[0].height <= 0) continue;
      const rect = rects[0];
      const point = (x: number, y: number): PdfPoint => {
        const [px, py] = viewport.convertToPdfPoint(x - box.left, y - box.top);
        return [px, py];
      };
      const quad: PdfQuad = [point(rect.left, rect.top), point(rect.right, rect.top), point(rect.right, rect.bottom), point(rect.left, rect.bottom)];
      if (quad.every(point => point.every(Number.isFinite))) result.push({ pageNumber: metadata.pageNumber, start: fragment.start, end: fragment.end, quad });
    }
    return result;
  } finally { signal.removeEventListener('abort', cancel); layer.cancel(); container.remove(); }
}

export async function measureOriginalityPdfDocument(pdf: PDFDocumentProxy, plan: PdfAnnotationPlan, signal: AbortSignal, onProgress: (completed: number, total: number) => void) {
  const resolved: ResolvedPdfRange[] = [];
  const canvas = document.createElement('canvas');
  try {
    for (const metadata of plan.pages) {
      checkPdfReviewAbort(signal);
      if (plan.marks.some(mark => mark.pageNumber === metadata.pageNumber)) {
        const page = await pdf.getPage(metadata.pageNumber);
        try {
          // Rendering loads the page's actual fonts before measuring its text layer.
          await drawOriginalityPdfPage(page, canvas, signal);
          resolved.push(...await measureOriginalityPdfRanges(page, metadata, plan, signal));
        } finally { page.cleanup(); }
      }
      onProgress(metadata.pageNumber, plan.pages.length);
    }
    return resolved;
  } finally { canvas.width = 0; canvas.height = 0; }
}
