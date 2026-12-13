import type { ExtractedPdfPage } from './documentPageAnchors';

export const PDF_FLOW_VERSION = 'pdf-flow-boundaries-1';
export const PDF_FLOW_REASONS = ['unanchored-text', 'unsupported-text-direction', 'outside-page', 'backtracking', 'overlapping-runs', 'wide-inline-gap'] as const;
export type PdfFlowReason = typeof PDF_FLOW_REASONS[number];
export type PdfReadingFlow = { version: typeof PDF_FLOW_VERSION; breakOffsets: number[]; reasons: PdfFlowReason[]; readingOrderVerified: false };
export type PdfDocumentFlow = { version: typeof PDF_FLOW_VERSION; flaggedPages: Array<{ pageNumber: number; reasons: PdfFlowReason[] }> };
export const PDF_FLOW_NOTICE = 'Detected layout gaps split matching sequences. Flagged reading order needs review and has no final score. No text was rearranged; absence of a flag does not verify reading order.';

export function pdfFlowWindowBounds(length: number, cuts: readonly number[] | undefined, at: number) {
  if (!cuts?.length) return { start: 0, end: length };
  let low = 0, high = cuts.length;
  while (low < high) { const middle = (low + high) >>> 1; if (cuts[middle] <= at) low = middle + 1; else high = middle; }
  return { start: cuts[low - 1] ?? 0, end: cuts[low] ?? length };
}

/** Detect stream-order hazards, not semantic reading order. Keep page text and offsets intact. */
export function inspectPdfReadingFlow(page: Pick<ExtractedPdfPage, 'text' | 'spans' | 'viewBox'>): PdfReadingFlow {
  const cuts = new Set<number>(), reasons = new Set<PdfFlowReason>();
  let previous: { left: number; right: number; top: number; bottom: number; height: number } | undefined;
  let isolateNext = false;
  for (const span of page.spans) {
    if (!span.text.trim()) continue;
    const mark = (reason: PdfFlowReason) => { reasons.add(reason); cuts.add(span.start); isolateNext = true; };
    if (isolateNext) { cuts.add(span.start); isolateNext = false; }
    if (!span.quad) { mark('unanchored-text'); previous = undefined; continue; }
    const q = span.quad, bounds = { left: Math.min(...q.map(p => p[0])), right: Math.max(...q.map(p => p[0])),
      top: Math.max(...q.map(p => p[1])), bottom: Math.min(...q.map(p => p[1])), height: Math.max(1, Math.hypot(q[0][0] - q[3][0], q[0][1] - q[3][1])) };
    if (span.direction !== 'ltr' || q[1][0] <= q[0][0] || Math.abs(q[1][1] - q[0][1]) > (q[1][0] - q[0][0]) * .15) mark('unsupported-text-direction');
    const box = page.viewBox;
    if (box.length !== 4 || !box.every(Number.isFinite) || bounds.left < box[0] - 2 || bounds.right > box[2] + 2 || bounds.bottom < box[1] - 2 || bounds.top > box[3] + 2) mark('outside-page');
    if (previous) {
      const height = Math.max(previous.height, bounds.height), sameLine = Math.abs(bounds.bottom - previous.bottom) <= height * .45;
      if (bounds.top > previous.top + height * .8) mark('backtracking');
      else if (sameLine && bounds.left < previous.right - Math.max(2, height * .2)) mark('overlapping-runs');
      else if (sameLine && bounds.left - previous.right > Math.max(36, height * 2.5)) mark('wide-inline-gap');
      else if (previous.bottom - bounds.top > Math.max(48, height * 4)) cuts.add(span.start);
    }
    previous = bounds;
  }
  if (reasons.size) { cuts.add(0); cuts.add(page.text.length); }
  return { version: PDF_FLOW_VERSION, breakOffsets: [...cuts].sort((a, b) => a - b), reasons: PDF_FLOW_REASONS.filter(reason => reasons.has(reason)), readingOrderVerified: false };
}

export function pdfFlowSummary(pages: readonly ExtractedPdfPage[]): PdfDocumentFlow | undefined {
  if (!pages.some(page => page.readingFlow)) return undefined;
  return { version: PDF_FLOW_VERSION, flaggedPages: pages.filter(page => page.readingFlow?.reasons.length)
    .map(page => ({ pageNumber: page.pageNumber, reasons: page.readingFlow!.reasons })) };
}
