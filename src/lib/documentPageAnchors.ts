export const PAGE_ANCHOR_VERSION = 'pdf-text-layer-v2';

export type PdfPoint = readonly [number, number];
export type PdfQuad = readonly [PdfPoint, PdfPoint, PdfPoint, PdfPoint];
export type PdfTextAnchor = {
  start: number;
  end: number;
  text: string;
  fontName: string;
  direction: string;
  // PDF user-space coordinates, before page rotation or viewport scaling.
  quad: PdfQuad | null;
  precision: 'text-run-font-metrics' | 'estimated-text-run' | 'unavailable';
};
export type ExtractedPdfPage = {
  pageNumber: number;
  viewBox: readonly number[];
  rotation: number;
  userUnit?: number;
  text: string;
  spans: PdfTextAnchor[];
  status: 'text-readable' | 'no-readable-text' | 'read-failed';
  unanchoredRuns: number;
  readingFlow?: PdfReadingFlow;
};
export type PdfTextCoverage = {
  version: typeof PAGE_ANCHOR_VERSION;
  totalPages: number;
  textPages: number;
  noReadableTextPages: number[];
  failedPages: number[];
  unanchoredRuns: number;
  completeTextLayer: boolean;
  ocrPerformed: false;
  // A readable text layer does not establish that image-only content was read.
  scope: 'embedded-text-only';
};

type FontMetrics = { ascent?: number; descent?: number; vertical?: boolean };
type PageInput = {
  pageNumber: number;
  viewBox: readonly number[];
  rotation: number;
  userUnit?: number;
  items: readonly unknown[];
  styles?: Record<string, FontMetrics>;
};

function runQuad(transform: unknown, width: unknown, height: unknown, metrics?: FontMetrics) {
  if (!Array.isArray(transform) || transform.length !== 6 || !transform.every(Number.isFinite)
    || typeof width !== 'number' || !Number.isFinite(width) || width <= 0
    || typeof height !== 'number' || !Number.isFinite(height) || height <= 0 || metrics?.vertical) return null;
  const [a, b, c, d, x, y] = transform as number[];
  const baseline = Math.hypot(a, b);
  const upright = Math.hypot(c, d);
  if (!baseline || !upright) return null;
  const metricsKnown = Number.isFinite(metrics?.ascent) && Number.isFinite(metrics?.descent)
    && metrics!.ascent! > metrics!.descent!;
  const ascent = metricsKnown ? metrics!.ascent! : 0.8;
  const descent = metricsKnown ? metrics!.descent! : -0.2;
  const point = (along: number, rise: number): PdfPoint => [
    x + a / baseline * along + c / upright * rise * height,
    y + b / baseline * along + d / upright * rise * height,
  ];
  const quad: PdfQuad = [point(0, ascent), point(width, ascent), point(width, descent), point(0, descent)];
  if (!quad.every(point => point.every(Number.isFinite))) return null;
  return { quad, precision: metricsKnown ? 'text-run-font-metrics' as const : 'estimated-text-run' as const };
}

export function capturePdfPage(input: PageInput): ExtractedPdfPage {
  let text = '';
  const spans: PdfTextAnchor[] = [];
  for (const value of input.items) {
    if (!value || typeof value !== 'object' || !('str' in value) || typeof value.str !== 'string') continue;
    const item = value as { str: string; fontName?: string; dir?: string; transform?: unknown; width?: unknown; height?: unknown; hasEOL?: boolean };
    if (item.str) {
      if (text && !/\s$/.test(text) && !/^\s/.test(item.str)) text += ' ';
      const start = text.length;
      text += item.str;
      const geometry = runQuad(item.transform, item.width, item.height, input.styles?.[item.fontName || '']);
      spans.push({ start, end: text.length, text: item.str, fontName: item.fontName || '', direction: item.dir || 'unknown',
        quad: geometry?.quad ?? null, precision: geometry?.precision ?? 'unavailable' });
    }
    if (item.hasEOL && text && !text.endsWith('\n')) text += '\n';
  }
  return { pageNumber: input.pageNumber, viewBox: [...input.viewBox], rotation: input.rotation, userUnit: input.userUnit ?? 1, text, spans,
    status: text.trim() ? 'text-readable' : 'no-readable-text',
    unanchoredRuns: spans.filter(span => span.text.trim() && !span.quad).length };
}

export function pdfTextCoverage(pages: readonly ExtractedPdfPage[]): PdfTextCoverage {
  return { version: PAGE_ANCHOR_VERSION, totalPages: pages.length,
    textPages: pages.filter(page => page.status === 'text-readable').length,
    noReadableTextPages: pages.filter(page => page.status === 'no-readable-text').map(page => page.pageNumber),
    failedPages: pages.filter(page => page.status === 'read-failed').map(page => page.pageNumber),
    unanchoredRuns: pages.reduce((sum, page) => sum + page.unanchoredRuns, 0),
    completeTextLayer: pages.length > 0 && pages.every(page => page.status === 'text-readable'),
    ocrPerformed: false, scope: 'embedded-text-only' };
}

/** Return whole text-run anchors only; do not pretend to know individual glyph widths. */
export function anchorsForPageRange(page: ExtractedPdfPage, start: number, end: number): PdfTextAnchor[] {
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > page.text.length || start >= end) {
    throw new Error('The highlighted range does not belong to this page.');
  }
  return page.spans.filter(span => span.start < end && span.end > start);
}
import type { PdfReadingFlow } from './pdfReadingFlow';

