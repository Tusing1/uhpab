import { comparisonWords, type SuppliedSourceReport } from './originalityComparison';

export const REVIEW_RENDERING_VERSION = 'extracted-text-review-rendering-1';
export type ReviewRenderingContext = {
  version: typeof REVIEW_RENDERING_VERSION;
  originalName: string;
  originalSourceSha256: string | null;
  originalTextSha256: string;
  originalScope: 'extracted-word-text' | 'supplied-text';
};

/** A review rendering is a derivative, never replacement evidence for the upload. */
export async function verifyReviewRendering(original: SuppliedSourceReport, rendered: SuppliedSourceReport): Promise<ReviewRenderingContext> {
  if (original.manuscript.textScope === 'embedded-pdf-text' || rendered.manuscript.textScope !== 'embedded-pdf-text'
    || !rendered.manuscript.sourceSha256 || rendered.manuscript.partial) throw new Error('A complete text review rendering is required.');
  const before = comparisonWords(original.manuscript.segments), after = comparisonWords(rendered.manuscript.segments);
  const glyphs = (report: SuppliedSourceReport) => report.manuscript.segments.map(segment => segment.text).join('').replace(/\s/gu, '').normalize('NFKC');
  if (before.length !== after.length || before.some((word, index) => word.value !== after[index].value) || glyphs(original) !== glyphs(rendered)) {
    throw new Error('The review rendering changed the readable word sequence. No annotated result was produced. The original is unchanged.');
  }
  for (const field of ['version', 'phraseVersion', 'minimumMatchWords', 'excludeStandardPhrases', 'totalWords', 'excludedWords', 'eligibleWords', 'matchedWords', 'similarityPercent', 'complete'] as const) {
    if (original[field] !== rendered[field]) throw new Error('The review rendering changed the comparison. Keep the original result and try a text-based PDF.');
  }
  if (JSON.stringify(original.scoring ?? null) !== JSON.stringify(rendered.scoring ?? null)) throw new Error('The review rendering changed the exclusion policy or its accounting. Keep the original result.');
  if (JSON.stringify(original.matching ?? null) !== JSON.stringify(rendered.matching ?? null)) throw new Error('The review rendering changed the matching version. Keep the original result.');
  if (original.pdfFlowVersion !== rendered.pdfFlowVersion) throw new Error('The review rendering changed the PDF reading-flow policy. Keep the original result.');
  if (original.matching) {
    const alignmentIdentity = (report: SuppliedSourceReport) => report.matches.map(match => ({ id: match.id, method: match.method, sourceId: match.sourceId, start: match.wordStart, end: match.wordEnd, words: match.wordCount,
      ranges: match.alignment?.ranges ?? null, changedManuscript: match.alignment?.manuscriptChangedWords ?? 0, changedSource: match.alignment?.sourceChangedWords ?? 0,
      manuscript: comparisonWords(match.manuscriptSpans.map(span => ({ pageNumber: null, text: span.text }))).map(word => word.value),
      source: comparisonWords(match.sourceSpans.map(span => ({ pageNumber: null, text: span.text }))).map(word => word.value) }));
    if (JSON.stringify(alignmentIdentity(original)) !== JSON.stringify(alignmentIdentity(rendered))) throw new Error('The review rendering changed the aligned source evidence. No annotated report was produced.');
  }
  if (original.sources.length !== rendered.sources.length || original.sources.some((source, index) => source.id !== rendered.sources[index].id
    || source.sourceSha256 !== rendered.sources[index].sourceSha256 || source.matchedWords !== rendered.sources[index].matchedWords)) {
    throw new Error('The review rendering uses different comparison sources.');
  }
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(original.manuscript.segments)));
  return { version: REVIEW_RENDERING_VERSION, originalName: original.manuscript.name, originalSourceSha256: original.manuscript.sourceSha256,
    originalTextSha256: Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join(''), originalScope: original.manuscript.textScope };
}
