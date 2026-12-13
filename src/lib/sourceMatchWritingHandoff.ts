import type { SuppliedSourceReport } from './originalityComparison';
import { isReviewToolHandoff, type ReviewToolHandoff } from './toolHandoff';
import { writingSourceContextSchema, writingSourceLabel } from './writingSourceContext';

export function sourceMatchWritingHandoff(report: SuppliedSourceReport, matchId: number, userId: string): ReviewToolHandoff {
  if (!userId) throw new Error('Sign in before opening a private writing review.');
  const match = report.matches.find(item => item.id === matchId);
  if (!match) throw new Error('This matching passage is no longer available. Keep the current comparison open.');
  const source = report.sources.find(item => item.id === match.sourceId && item.sourceNumber === match.sourceNumber);
  if (!source) throw new Error('The source for this passage could not be verified.');
  const spans = match.alignment?.manuscriptWindowSpans ?? match.manuscriptSpans;
  if (!spans.length) throw new Error('No readable manuscript passage is available for writing review.');
  let previous: typeof spans[number] | undefined;
  for (const span of spans) {
    const segment = report.manuscript.segments[span.segmentIndex];
    if (!segment || !Number.isSafeInteger(span.start) || !Number.isSafeInteger(span.end)
      || span.start < 0 || span.end <= span.start || span.end > segment.text.length
      || span.pageNumber !== segment.pageNumber || segment.text.slice(span.start, span.end) !== span.text
      || previous && (span.segmentIndex < previous.segmentIndex || span.segmentIndex === previous.segmentIndex && span.start < previous.end)
      || segment.flowBreaks?.some(cut => cut > span.start && cut < span.end)) {
      throw new Error('The manuscript passage no longer matches its page evidence. Reopen the comparison before continuing.');
    }
    previous = span;
  }
  const pageNumber = spans.every(span => span.pageNumber === spans[0].pageNumber) ? spans[0].pageNumber : null;
  const sourceMatch = writingSourceContextSchema.parse({ version: 'supplied-match-writing-context-1', comparisonVersion: report.version,
    sourceId: source.id, sourceName: source.name, sourceNumber: source.sourceNumber, matchId: match.id, pageNumber });
  const handoff: ReviewToolHandoff = {
    ownerId: userId, sourceTool: 'plagiarism-checker', fileName: report.manuscript.name,
    selectedText: spans.map(span => span.text).join('\n\n'), pageNumber, sourceMatch,
    issueLabel: writingSourceLabel(sourceMatch),
  };
  if (!isReviewToolHandoff(handoff)) throw new Error('This passage exceeds the writing-transfer limit. Keep the comparison and review a smaller section separately.');
  return handoff;
}
