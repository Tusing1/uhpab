import { comparisonWords, type ComparisonSpan, type SuppliedSourceReport, type VerifiedSourceMatch } from './originalityComparison';
import { pdfFlowWindowBounds } from './pdfReadingFlow';

export const MATCH_EVIDENCE_VERSION = 'readable-match-context-1';
export type MatchContextEvidence = {
  version: typeof MATCH_EVIDENCE_VERSION;
  quotation: 'paired-visible' | 'partly-visible' | 'not-established';
  citationCues: ComparisonSpan[];
};
export const quotationEvidenceLabel = (value: MatchContextEvidence['quotation']) => ({
  'paired-visible': 'Paired double quotation visible',
  'partly-visible': 'Part of this match has paired double quotes',
  'not-established': 'Quotation status needs review',
})[value];
export const citationEvidenceLabel = (value: MatchContextEvidence) => value.citationCues.length
  ? 'Nearby author-year wording visible' : 'Citation status needs review';
export const MATCH_EVIDENCE_NOTICE = 'Readable-text cues only; citation wording is sampled within 180 characters of passage edges, without crossing a readable blank line. Nearby wording does not establish that this source is cited, that the reference is correct, or that reuse is permitted. Block quotations and other citation styles need manual review. Similarity marks are unchanged.';

type Window = { start: number; end: number };
const firstEndingAfter = (items: Window[], at: number) => {
  let low = 0, high = items.length;
  while (low < high) { const middle = (low + high) >>> 1; if (items[middle].end <= at) low = middle + 1; else high = middle; }
  return low;
};

/** Presentation-only evidence. Does not modify or reclassify a saved comparison. */
export function createMatchContextReview(report: Pick<SuppliedSourceReport, 'manuscript'>) {
  const segments = report.manuscript.segments, quoted = new Map<number, Window[]>();
  let opening: { segment: number; offset: number; close: string } | null = null;
  for (let segment = 0; segment < segments.length; segment++) {
    const current = segments[segment], previous = segments[segment - 1];
    if (!/[\p{L}\p{N}]/u.test(current.text) || (previous?.pageNumber !== null && previous?.pageNumber !== undefined && current.pageNumber !== null
      && current.pageNumber !== previous.pageNumber && current.pageNumber !== previous.pageNumber + 1)) opening = null;
    if (!/[\p{L}\p{N}]/u.test(current.text)) continue;
    if (previous?.flowBreaks?.at(-1) === previous?.text.length && previous) opening = null;
    const cuts = current.flowBreaks ?? []; let cutIndex = 0;
    for (let index = 0; index < current.text.length; index++) {
      while (cutIndex < cuts.length && cuts[cutIndex] <= index) { opening = null; cutIndex++; }
      const char = current.text[index];
      if (current.text[index - 1] === '\\') continue;
      if (!opening) {
        if ((char === '"' || char === '\u201c' || char === '\u00ab') && !/[\p{L}\p{N}\\]/u.test(current.text[index - 1] || '')) {
          opening = { segment, offset: index + 1, close: char === '\u201c' ? '\u201d' : char === '\u00ab' ? '\u00bb' : '"' };
        }
      } else if (char === opening.close) {
        const windows = Array.from({ length: segment - opening.segment + 1 }, (_, n) => {
          const at = opening!.segment + n;
          return { segment: at, start: at === opening!.segment ? opening!.offset : 0, end: at === segment ? index : segments[at].text.length };
        });
        const count = comparisonWords(windows.map(item => ({ pageNumber: segments[item.segment].pageNumber, text: segments[item.segment].text.slice(item.start, item.end) }))).length;
        if (count <= 2000) for (const item of windows) { const list = quoted.get(item.segment) ?? []; list.push({ start: item.start, end: item.end }); quoted.set(item.segment, list); }
        opening = null;
      }
    }
  }
  return (match: VerifiedSourceMatch): MatchContextEvidence => {
    let anyQuoted = false, fullyQuoted = match.manuscriptSpans.length > 0;
    const citationCues: ComparisonSpan[] = [], seen = new Set<string>();
    for (const span of match.manuscriptSpans) {
      const text = segments[span.segmentIndex]?.text;
      // Reject stale or caller-invented offsets rather than attaching cues to different text.
      if (text === undefined || span.start < 0 || span.end <= span.start || span.end > text.length || segments[span.segmentIndex].pageNumber !== span.pageNumber
        || text.slice(span.start, span.end) !== span.text) return { version: MATCH_EVIDENCE_VERSION, quotation: 'not-established', citationCues: [] };
      const windows = quoted.get(span.segmentIndex) ?? [], first = windows[firstEndingAfter(windows, span.start)];
      anyQuoted ||= !!first && first.start < span.end;
      fullyQuoted &&= !!first && first.start <= span.start && first.end >= span.end;
      // Two bounded edge windows avoid a document-sized scan for every long match.
      for (const anchor of [span.start, span.end]) {
        let start = Math.max(0, anchor - 180), end = Math.min(text.length, anchor + 180);
        const flow = pdfFlowWindowBounds(text.length, segments[span.segmentIndex].flowBreaks, anchor === span.end ? anchor - 1 : anchor);
        start = Math.max(start, flow.start); end = Math.min(end, flow.end);
        const local = text.slice(start, end), relative = anchor - start;
        for (const boundary of local.matchAll(/\r?\n[ \t]*\r?\n|\u2029/g)) {
          if (boundary.index! + boundary[0].length <= relative) start = anchor - relative + boundary.index! + boundary[0].length;
          else if (boundary.index! >= relative) { end = anchor - relative + boundary.index!; break; }
        }
        const fragment = text.slice(start, end);
        const name = "[\\p{Lu}][\\p{L}\\p{M}'\u2019-]{1,40}(?:[ \\t]+(?:[\\p{Lu}][\\p{L}\\p{M}'\u2019-]{1,40}|and|&|et[ \\t]+al\\.?)){0,5}";
        const cue = new RegExp(`(?:${name}[ \\t]*\\([ \\t]*(?:19|20)\\d{2}[a-z]?[ \\t]*\\)|\\([ \\t]*${name}[ \\t]*,[ \\t]*(?:19|20)\\d{2}[a-z]?(?:[ \\t]*,[ \\t]*p{1,2}\\.[ \\t]*\\d{1,5}(?:-\\d{1,5})?)?[ \\t]*\\))`, 'gu');
        for (const found of fragment.matchAll(cue)) {
          if (/^(?:Table|Figure|Chapter|Appendix|Page|Total|Year|Budget)\s*\(/.test(found[0])) continue;
          const from = start + found.index!, to = from + found[0].length, key = `${span.segmentIndex}:${from}:${to}`;
          if (found[0][0] !== '(' && /[\p{L}\p{N}]$/u.test(text.slice(Math.max(0, from - 2), from))) continue;
          if (seen.has(key) || citationCues.length >= 2) continue;
          seen.add(key); citationCues.push({ segmentIndex: span.segmentIndex, pageNumber: span.pageNumber, start: from, end: to, text: text.slice(from, to) });
        }
      }
    }
    return { version: MATCH_EVIDENCE_VERSION, quotation: fullyQuoted ? 'paired-visible' : anyQuoted ? 'partly-visible' : 'not-established', citationCues };
  };
}
