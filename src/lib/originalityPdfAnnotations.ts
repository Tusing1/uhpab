import { anchorsForPageRange, type ExtractedPdfPage, type PdfQuad } from './documentPageAnchors';
import { ORIGINALITY_COMPARISON_VERSION, type ComparisonSpan, type SuppliedSourceReport } from './originalityComparison';
import { pdfFlowSummary } from './pdfReadingFlow';

export const PDF_ANNOTATION_VERSION = 'original-page-annotations-1';
export const sourceColors: readonly (readonly [number, number, number])[] = [
  [190, 44, 65], [32, 97, 193], [7, 128, 103], [125, 71, 171],
  [172, 116, 9], [7, 126, 154], [52, 78, 137], [143, 82, 59],
];
export type ResolvedPdfRange = { pageNumber: number; start: number; end: number; quad: PdfQuad };
export type PdfAnnotationMark = {
  pageNumber: number; start: number; end: number; text: string;
  matchId: number | null; sourceNumber: number | null; excluded: boolean;
  quad: PdfQuad | null; precision: 'text-layer-range' | 'text-run' | 'approximate-run' | 'unavailable';
};
export type PdfAnnotationPlan = {
  version: typeof PDF_ANNOTATION_VERSION;
  sourceSha256: string;
  marks: PdfAnnotationMark[];
  pages: ExtractedPdfPage[];
  approximateMarks: number;
  unplacedMarks: number;
};
const rangeKey = (pageNumber: number, start: number, end: number) => `${pageNumber}:${start}:${end}`;

function checkedSpan(span: ComparisonSpan, pages: ExtractedPdfPage[]) {
  const page = pages[span.segmentIndex];
  if (!page || span.pageNumber !== page.pageNumber || !Number.isInteger(span.start) || !Number.isInteger(span.end)
    || span.start < 0 || span.end <= span.start || span.end > page.text.length || page.text.slice(span.start, span.end) !== span.text) {
    throw new Error('The saved match does not align with this original PDF. Compare the unchanged file again.');
  }
  return page;
}

export function buildPdfAnnotationPlan(report: SuppliedSourceReport, pages: ExtractedPdfPage[], resolved: ResolvedPdfRange[] = []): PdfAnnotationPlan {
  if (report.version !== ORIGINALITY_COMPARISON_VERSION || report.manuscript.textScope !== 'embedded-pdf-text'
    || !/^[a-f0-9]{64}$/.test(report.manuscript.sourceSha256 || '') || report.manuscript.segments.length !== pages.length
    || !pages.length || pages.length > 500) throw new Error('Original-page review needs the unchanged PDF and its current page records.');
  pages.forEach((page, index) => {
    if (page.pageNumber !== index + 1 || page.text !== report.manuscript.segments[index].text
      || page.pageNumber !== report.manuscript.segments[index].pageNumber) throw new Error('The original PDF page records have changed. Reopen and compare the file again.');
    if (report.manuscript.pdfFlow && JSON.stringify(page.readingFlow?.breakOffsets) !== JSON.stringify(report.manuscript.segments[index].flowBreaks)) throw new Error('The PDF reading-flow boundaries changed. Reopen and compare the file again.');
  });
  if (report.manuscript.pdfFlow && JSON.stringify(pdfFlowSummary(pages)) !== JSON.stringify(report.manuscript.pdfFlow)) throw new Error('The PDF reading-flow assessment changed. Reopen and compare the file again.');
  const measurements = new Map<string, ResolvedPdfRange>();
  if (resolved.length > 50_000) throw new Error('There are too many measured highlight regions.');
  for (const range of resolved) {
    const page = pages[range.pageNumber - 1];
    if (!page || !Number.isInteger(range.pageNumber) || !Number.isInteger(range.start) || !Number.isInteger(range.end)
      || range.start < 0 || range.end <= range.start || range.end > page.text.length
      || !range.quad || range.quad.length !== 4
      || !range.quad.every(point => point.length === 2 && point.every(value => Number.isFinite(value) && Math.abs(value) <= 100_000))) {
      throw new Error('A highlight has invalid coordinates. Prepare the report again.');
    }
    const key = rangeKey(range.pageNumber, range.start, range.end);
    const existing = measurements.get(key);
    if (existing && JSON.stringify(existing.quad) !== JSON.stringify(range.quad)) throw new Error('A highlight has conflicting coordinates. Prepare the report again.');
    measurements.set(key, range);
  }
  const exclusions = new Map<number, Array<{ start: number; end: number }>>();
  for (const exclusion of report.exclusions) for (const span of exclusion.spans) {
    const page = checkedSpan(span, pages), ranges = exclusions.get(page.pageNumber) ?? [];
    ranges.push({ start: span.start, end: span.end }); exclusions.set(page.pageNumber, ranges);
  }
  const marks: PdfAnnotationMark[] = [];
  const append = (page: ExtractedPdfPage, start: number, end: number, matchId: number | null, sourceNumber: number | null, excluded: boolean) => {
    let coveredThrough = start;
    const unplaced = (from: number, to: number) => {
      const text = page.text.slice(from, to);
      if (to > from && /[\p{L}\p{N}]/u.test(text)) marks.push({ pageNumber: page.pageNumber, start: from, end: to, text,
        matchId, sourceNumber, excluded, quad: null, precision: 'unavailable' });
    };
    for (const anchor of anchorsForPageRange(page, start, end)) {
      const from = Math.max(start, anchor.start), to = Math.min(end, anchor.end);
      unplaced(coveredThrough, from);
      coveredThrough = Math.max(coveredThrough, to);
      if (!/[\p{L}\p{N}]/u.test(page.text.slice(from, to))) continue;
      const measured = measurements.get(rangeKey(page.pageNumber, from, to));
      marks.push({ pageNumber: page.pageNumber, start: from, end: to, text: page.text.slice(from, to), matchId, sourceNumber, excluded,
        quad: measured?.quad ?? anchor.quad,
        precision: measured ? 'text-layer-range' : !anchor.quad ? 'unavailable'
          : from === anchor.start && to === anchor.end && anchor.precision === 'text-run-font-metrics' ? 'text-run' : 'approximate-run' });
      if (marks.length > 50_000) throw new Error('There are too many highlight regions for this PDF report. Compare a smaller document.');
    }
    unplaced(coveredThrough, end);
    if (marks.length > 50_000) throw new Error('There are too many highlight regions for this PDF report. Compare a smaller document.');
  };
  const ids = new Set<number>();
  for (const match of report.matches) {
    if (!Number.isInteger(match.id) || match.id < 1 || ids.has(match.id)
      || !report.sources.some(source => source.id === match.sourceId && source.sourceNumber === match.sourceNumber)) {
      throw new Error('The report has ambiguous source or match identities. Run the comparison again.');
    }
    ids.add(match.id);
    for (const span of match.manuscriptSpans) {
      const page = checkedSpan(span, pages);
      let ranges = [{ start: span.start, end: span.end }];
      for (const exclusion of exclusions.get(page.pageNumber) ?? []) ranges = ranges.flatMap(range => {
        if (exclusion.end <= range.start || exclusion.start >= range.end) return [range];
        return [{ start: range.start, end: Math.min(range.end, exclusion.start) },
          { start: Math.max(range.start, exclusion.end), end: range.end }].filter(part => part.start < part.end);
      });
      for (const range of ranges) append(page, range.start, range.end, match.id, match.sourceNumber, false);
    }
  }
  for (const exclusion of report.exclusions) for (const span of exclusion.spans) append(checkedSpan(span, pages), span.start, span.end, null, null, true);
  return { version: PDF_ANNOTATION_VERSION, sourceSha256: report.manuscript.sourceSha256!, pages, marks,
    approximateMarks: marks.filter(mark => mark.precision === 'approximate-run').length,
    unplacedMarks: marks.filter(mark => mark.precision === 'unavailable').length };
}

export function displayedPdfSize(viewBox: readonly number[], rotation: number) {
  if (viewBox.length !== 4 || !viewBox.every(Number.isFinite) || ![0, 90, 180, 270].includes(rotation)) throw new Error('Unsupported PDF page geometry.');
  const width = viewBox[2] - viewBox[0], height = viewBox[3] - viewBox[1];
  if (width <= 0 || height <= 0 || width > 20000 || height > 20000) throw new Error('This PDF page exceeds the supported review dimensions.');
  return rotation % 180 === 0 ? { width, height } : { width: height, height: width };
}

export function rotatePdfPoint(point: readonly [number, number], viewBox: readonly number[], rotation: number): readonly [number, number] {
  displayedPdfSize(viewBox, rotation);
  const x = point[0] - viewBox[0], y = point[1] - viewBox[1], width = viewBox[2] - viewBox[0], height = viewBox[3] - viewBox[1];
  return rotation === 90 ? [y, width - x] : rotation === 180 ? [width - x, height - y] : rotation === 270 ? [height - y, x] : [x, y];
}
