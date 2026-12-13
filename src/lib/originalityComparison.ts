import type { ExtractedDocumentText } from './documentTextExtraction';
import { comparisonPolicySchema, ORIGINALITY_SCORING_VERSION, type ComparisonScoring, type ComparisonScoringPolicy, type ExclusionReason } from './originalityScoringPolicy';
import { findNearWordAlignments, nearMatchingSettings, NEAR_MATCH_VERSION, type NearMatchingSettings, type NearWordAlignment } from './originalityNearMatching';
import { PDF_FLOW_VERSION, pdfFlowSummary, pdfFlowWindowBounds, type PdfDocumentFlow } from './pdfReadingFlow';

export const ORIGINALITY_COMPARISON_VERSION = 'supplied-source-word-match-1';
export const STANDARD_PHRASE_VERSION = 'research-phrase-spans-1';
const standardPhrases = [
  'This chapter presents the background of the study',
  'This chapter presents the findings of the study',
  'This chapter presents the methodology of the study',
  'The findings are presented in this chapter',
];

export type ComparisonSegment = { pageNumber: number | null; text: string; flowBreaks?: number[] };
export type ComparisonDocument = {
  id: string;
  name: string;
  sourceSha256: string | null;
  extractionVersion: string | null;
  segments: ComparisonSegment[];
  partial: boolean;
  textScope: 'embedded-pdf-text' | 'extracted-word-text' | 'supplied-text';
  pdfFlow?: PdfDocumentFlow;
};
export type ComparisonSpan = { segmentIndex: number; pageNumber: number | null; start: number; end: number; text: string };
export type VerifiedSourceMatch = {
  id: number;
  sourceId: string;
  sourceNumber: number;
  wordStart: number;
  wordEnd: number;
  wordCount: number;
  manuscriptSpans: ComparisonSpan[];
  sourceSpans: ComparisonSpan[];
  method: 'normalized-word-sequence' | 'aligned-near-word-sequence';
  alignment?: NearWordAlignment & { version: typeof NEAR_MATCH_VERSION; manuscriptWindowSpans: ComparisonSpan[]; sourceWindowSpans: ComparisonSpan[] };
  eligibleWordCount?: number;
};
export type SuppliedSourceReport = {
  version: typeof ORIGINALITY_COMPARISON_VERSION;
  phraseVersion: typeof STANDARD_PHRASE_VERSION;
  scope: 'supplied-sources-only';
  minimumMatchWords: number;
  excludeStandardPhrases: boolean;
  manuscript: ComparisonDocument;
  sources: Array<ComparisonDocument & { sourceNumber: number; matchedWords: number }>;
  matches: VerifiedSourceMatch[];
  exclusions: Array<{ reason: ExclusionReason; wordStart: number; wordEnd: number; spans: ComparisonSpan[] }>;
  scoring?: ComparisonScoring;
  matching?: NearMatchingSettings;
  pdfFlowVersion?: typeof PDF_FLOW_VERSION;
  totalWords: number;
  excludedWords: number;
  eligibleWords: number;
  matchedWords: number;
  similarityPercent: number | null;
  complete: boolean;
};

type Word = { value: string; segmentIndex: number; start: number; end: number; breakBefore: boolean };

/** Offsets always address the untouched segment text, even when a ligature expands. */
export function comparisonWords(segments: readonly ComparisonSegment[]): Word[] {
  const result: Word[] = [];
  segments.forEach((segment, segmentIndex) => {
    let first = true, cutIndex = 0;
    const cuts = segment.flowBreaks ?? [];
    if (cuts.some((cut, index) => !Number.isSafeInteger(cut) || cut < 0 || cut > segment.text.length || index > 0 && cut <= cuts[index - 1])) throw new Error('PDF matching boundaries are invalid. Reopen the original file.');
    for (const match of segment.text.matchAll(/\p{N}+(?:[.,]\p{N}+)*(?:%|\u2030)?|[\p{L}\p{N}]+(?:['\u2019][\p{L}\p{N}]+)*/gu)) {
      const previous = result[result.length - 1];
      const previousPage = previous ? segments[previous.segmentIndex].pageNumber : null;
      let flowBreak = false;
      while (cutIndex < cuts.length && cuts[cutIndex] <= match.index!) { if (!previous || previous.segmentIndex !== segmentIndex || cuts[cutIndex] >= previous.end) flowBreak = true; cutIndex++; }
      const priorSegment = previous ? segments[previous.segmentIndex] : undefined;
      result.push({ value: match[0].normalize('NFKC').toLowerCase().replace(/\u2019/g, "'"),
        segmentIndex, start: match.index!, end: match.index! + match[0].length,
        breakBefore: flowBreak || first && !!previous && (previous.segmentIndex < segmentIndex - 1
          || priorSegment?.flowBreaks?.at(-1) === priorSegment?.text.length
          || (previousPage !== null && segment.pageNumber !== null && segment.pageNumber !== previousPage && segment.pageNumber !== previousPage + 1)) });
      first = false;
    }
  });
  return result;
}

export function comparisonDocument(id: string, name: string, text: string, extracted?: ExtractedDocumentText | null): ComparisonDocument {
  // Edited/pasted text must not inherit coordinates or provenance from an old upload.
  const current = extracted?.text === text ? extracted : null;
  const pdfPages = current?.sourceType === 'pdf' ? current.pdfPages : undefined;
  const pdfFlow = pdfPages ? pdfFlowSummary(pdfPages) : undefined;
  return { id, name, sourceSha256: current?.sourceSha256 ?? null,
    extractionVersion: current?.extractionVersion ?? null,
    segments: pdfPages?.map(page => ({ pageNumber: page.pageNumber, text: page.text, ...(page.readingFlow ? { flowBreaks: page.readingFlow.breakOffsets } : {}) })) ?? [{ pageNumber: null, text }],
    partial: current?.sourceType === 'pdf' && (!current.coverage?.completeTextLayer || !pdfPages || pdfPages.length !== current.pageCount || !!pdfFlow?.flaggedPages.length),
    textScope: current?.sourceType === 'pdf' ? 'embedded-pdf-text' : current?.sourceType === 'docx' ? 'extracted-word-text' : 'supplied-text', ...(pdfFlow ? { pdfFlow } : {}) };
}

function rangeSpans(document: ComparisonDocument, words: Word[], start: number, end: number): ComparisonSpan[] {
  const spans: ComparisonSpan[] = [];
  for (let index = start; index < end; index++) {
    const word = words[index];
    const last = spans[spans.length - 1];
    if (last?.segmentIndex === word.segmentIndex) {
      last.end = word.end;
      last.text = document.segments[word.segmentIndex].text.slice(last.start, last.end);
    } else {
      const segment = document.segments[word.segmentIndex];
      spans.push({ segmentIndex: word.segmentIndex, pageNumber: segment.pageNumber,
        start: word.start, end: word.end, text: segment.text.slice(word.start, word.end) });
    }
  }
  return spans;
}

const gramKey = (words: Word[], start: number, length: number) => {
  const slice = words.slice(start, start + length);
  return slice.some((word, index) => index > 0 && word.breakBefore) ? null : slice.map(word => word.value).join('\u001f');
};

export function validateComparisonFlow(document: ComparisonDocument) {
  const flow = document.pdfFlow;
  if (flow && (flow.version !== PDF_FLOW_VERSION || document.textScope !== 'embedded-pdf-text'
    || flow.flaggedPages.length > 0 && !document.partial)
    || !flow && document.segments.some(segment => segment.flowBreaks !== undefined)) throw new Error('PDF reading-flow metadata is unsupported or inconsistent. Reopen the original file.');
  if (!flow) return;
  for (const segment of document.segments) if (segment.flowBreaks?.some((cut, index, cuts) => !Number.isSafeInteger(cut)
    || cut < 0 || cut > segment.text.length || index > 0 && cut <= cuts[index - 1])) throw new Error('PDF matching boundaries are invalid. Reopen the original file.');
  if (new Set(flow.flaggedPages.map(page => page.pageNumber)).size !== flow.flaggedPages.length) throw new Error('PDF reading-flow pages are duplicated.');
  for (const page of flow.flaggedPages) {
    const segment = document.segments.find(segment => segment.pageNumber === page.pageNumber);
    if (!page.reasons.length || !segment || segment.flowBreaks?.[0] !== 0 || segment.flowBreaks.at(-1) !== segment.text.length) throw new Error('A flagged PDF page is missing its reading boundaries.');
  }
}

export function compareSuppliedSources(manuscript: ComparisonDocument, sources: ComparisonDocument[],
  options: { minimumMatchWords?: number; excludeStandardPhrases?: boolean; policy?: ComparisonScoringPolicy; nearMatchVersion?: typeof NEAR_MATCH_VERSION; pdfFlowVersion?: typeof PDF_FLOW_VERSION } = {}): SuppliedSourceReport {
  if (options.nearMatchVersion !== undefined && options.nearMatchVersion !== NEAR_MATCH_VERSION) throw new Error('This near-match version is not supported. No saved result was changed.');
  if (options.pdfFlowVersion !== undefined && options.pdfFlowVersion !== PDF_FLOW_VERSION) throw new Error('This PDF reading-flow version is not supported. No saved result was changed.');
  const pdfFlowVersion = options.pdfFlowVersion ?? ([manuscript, ...sources].some(document => document.pdfFlow) ? PDF_FLOW_VERSION : undefined);
  const policy = options.policy === undefined ? undefined : comparisonPolicySchema.parse(options.policy);
  const minimum = options.minimumMatchWords ?? 8;
  if (!Number.isInteger(minimum) || minimum < 8 || minimum > 50) throw new Error('Choose a minimum match length from 8 to 50 words.');
  if (!sources.length || sources.length > 8) throw new Error('Choose between one and eight comparison sources.');
  if (!manuscript.id || sources.some(source => !source.id || source.id === manuscript.id)
    || new Set(sources.map(source => source.id)).size !== sources.length) throw new Error('Each comparison document needs its own identity.');
  for (const document of [manuscript, ...sources]) validateComparisonFlow(document);
  if ([manuscript, ...sources].reduce((sum, document) => sum + document.segments.reduce((size, segment) => size + segment.text.length, 0), 0) > 8_000_000) {
    throw new Error('This comparison exceeds the local eight-million-character limit. Compare fewer sources.');
  }
  const wordSets = [manuscript, ...sources].map(document => comparisonWords(document.segments));
  if (!wordSets[0].length || wordSets.slice(1).some(words => !words.length)) throw new Error('Each document must contain readable words.');
  if (wordSets.reduce((sum, words) => sum + words.length, 0) > 500_000) throw new Error('This comparison exceeds the local 500,000-word limit. Compare fewer sources.');
  const words = wordSets[0];
  const index = new Map<string, Array<{ sourceIndex: number; position: number }>>();
  wordSets.slice(1).forEach((sourceWords, sourceIndex) => {
    for (let position = 0; position <= sourceWords.length - minimum; position++) {
      const key = gramKey(sourceWords, position, minimum);
      if (key === null) continue;
      const entries = index.get(key) ?? [];
      entries.push({ sourceIndex, position });
      index.set(key, entries);
    }
  });
  const matches: VerifiedSourceMatch[] = [];
  const diagonalEnds = new Map<string, number>();
  let operations = 0;
  for (let position = 0; position <= words.length - minimum; position++) {
    const key = gramKey(words, position, minimum);
    if (key === null) continue;
    for (const candidate of index.get(key) ?? []) {
      if (++operations > 2_000_000) throw new Error('The documents contain too many repeated sequences for this local comparison. No final score was produced.');
      const diagonal = `${candidate.sourceIndex}:${candidate.position - position}`;
      if ((diagonalEnds.get(diagonal) ?? -1) >= position + minimum) continue;
      const sourceWords = wordSets[candidate.sourceIndex + 1];
      let length = minimum;
      while (position + length < words.length && candidate.position + length < sourceWords.length
        && !words[position + length].breakBefore && !sourceWords[candidate.position + length].breakBefore
        && words[position + length].value === sourceWords[candidate.position + length].value) {
        if (++operations > 2_000_000) throw new Error('The comparison reached its processing limit. No final score was produced.');
        length++;
      }
      diagonalEnds.set(diagonal, position + length);
      if (matches.length >= 10_000) throw new Error('Too many matching passages to finish this local comparison. No final score was produced.');
      matches.push({ id: matches.length + 1, sourceId: sources[candidate.sourceIndex].id, sourceNumber: candidate.sourceIndex + 1,
        wordStart: position, wordEnd: position + length, wordCount: length,
        manuscriptSpans: rangeSpans(manuscript, words, position, position + length),
        sourceSpans: rangeSpans(sources[candidate.sourceIndex], sourceWords, candidate.position, candidate.position + length),
        method: 'normalized-word-sequence' });
    }
  }
  if (options.nearMatchVersion) for (let sourceIndex = 0; sourceIndex < sources.length; sourceIndex++) {
    const sourceWords = wordSets[sourceIndex + 1];
    const candidates = findNearWordAlignments(words, sourceWords, matches.filter(match => match.sourceId === sources[sourceIndex].id).map(match => ({ start: match.wordStart, end: match.wordEnd })), minimum);
    for (const alignment of candidates) {
      if (matches.length >= 10_000) throw new Error('Too many matching passages to finish this comparison. No final score was produced.');
      matches.push({ id: matches.length + 1, sourceId: sources[sourceIndex].id, sourceNumber: sourceIndex + 1, wordStart: alignment.manuscriptStart, wordEnd: alignment.manuscriptEnd,
        wordCount: alignment.ranges.reduce((sum, range) => sum + range.length, 0), method: 'aligned-near-word-sequence',
        manuscriptSpans: alignment.ranges.flatMap(range => rangeSpans(manuscript, words, range.manuscriptStart, range.manuscriptStart + range.length)),
        sourceSpans: alignment.ranges.flatMap(range => rangeSpans(sources[sourceIndex], sourceWords, range.sourceStart, range.sourceStart + range.length)),
        alignment: { ...alignment, version: NEAR_MATCH_VERSION, manuscriptWindowSpans: rangeSpans(manuscript, words, alignment.manuscriptStart, alignment.manuscriptEnd),
          sourceWindowSpans: rangeSpans(sources[sourceIndex], sourceWords, alignment.sourceStart, alignment.sourceEnd) } });
    }
  }
  const excluded = new Uint8Array(words.length);
  const exclusions: SuppliedSourceReport['exclusions'] = [];
  if (options.excludeStandardPhrases !== false) {
    for (const phrase of standardPhrases) {
      const phraseWords = comparisonWords([{ pageNumber: null, text: phrase }]);
      for (let position = 0; position <= words.length - phraseWords.length; position++) {
        if (!phraseWords.every((word, offset) => word.value === words[position + offset].value && (!offset || !words[position + offset].breakBefore))) continue;
        const end = position + phraseWords.length;
        excluded.fill(1, position, end);
        exclusions.push({ reason: 'standard-research-phrase', wordStart: position, wordEnd: end,
          spans: rangeSpans(manuscript, words, position, end) });
      }
    }
  }
  const scoring = policy ? applyScoringExclusions(manuscript, words, excluded, exclusions, policy) : undefined;
  if (scoring || options.nearMatchVersion) for (const match of matches) {
    let eligible = 0; for (const range of matchedManuscriptRanges(match)) for (let index = range.start; index < range.end; index++) if (!excluded[index]) eligible++;
    match.eligibleWordCount = eligible;
  }
  const allMatched = new Uint8Array(words.length);
  const reviewedSources = sources.map((source, sourceIndex) => {
    const matched = new Uint8Array(words.length);
    for (const match of matches) if (match.sourceId === source.id) for (const range of matchedManuscriptRanges(match)) matched.fill(1, range.start, range.end);
    let matchedWords = 0;
    matched.forEach((value, index) => { if (value && !excluded[index]) { matchedWords++; allMatched[index] = 1; } });
    return { ...source, sourceNumber: sourceIndex + 1, matchedWords };
  });
  const excludedWords = excluded.reduce((sum, value) => sum + value, 0);
  const matchedWords = allMatched.reduce((sum, value) => sum + value, 0);
  const eligibleWords = words.length - excludedWords;
  const complete = !manuscript.partial && sources.every(source => !source.partial)
    && (!pdfFlowVersion || [manuscript, ...sources].every(document => document.textScope !== 'embedded-pdf-text' || document.pdfFlow));
  return { version: ORIGINALITY_COMPARISON_VERSION, phraseVersion: STANDARD_PHRASE_VERSION, scope: 'supplied-sources-only',
    minimumMatchWords: minimum, excludeStandardPhrases: options.excludeStandardPhrases !== false,
    manuscript, sources: reviewedSources, matches, exclusions, totalWords: words.length, excludedWords, eligibleWords, matchedWords,
    similarityPercent: complete && eligibleWords > 0 ? Math.round(matchedWords / eligibleWords * 1000) / 10 : null, complete, ...(scoring ? { scoring } : {}),
    ...(options.nearMatchVersion ? { matching: nearMatchingSettings(minimum) } : {}), ...(pdfFlowVersion ? { pdfFlowVersion } : {}) };
}

export function matchedManuscriptRanges(match: VerifiedSourceMatch) {
  return match.alignment ? match.alignment.ranges.map(range => ({ start: range.manuscriptStart, end: range.manuscriptStart + range.length })) : [{ start: match.wordStart, end: match.wordEnd }];
}

/** Versioned score settings do not change the legacy matcher or old saved report bytes. */
function applyScoringExclusions(document: ComparisonDocument, words: Word[], excluded: Uint8Array, exclusions: SuppliedSourceReport['exclusions'], policy: ComparisonScoringPolicy): ComparisonScoring {
  const reasons: ExclusionReason[] = ['standard-research-phrase', 'paired-quotation', 'reference-list', 'supplied-template'];
  const counts = new Map<ExclusionReason, number>(reasons.map(reason => [reason, 0]));
  counts.set('standard-research-phrase', excluded.reduce((sum, value) => sum + value, 0));
  const warnings: string[] = [];
  const add = (reason: ExclusionReason, start: number, end: number) => {
    if (start >= end) return;
    if (exclusions.length >= 10_000) throw new Error('The exclusion settings produce more than 10,000 ranges. No final score was produced.');
    let unique = 0; for (let index = start; index < end; index++) if (!excluded[index]) { excluded[index] = 1; unique++; }
    counts.set(reason, counts.get(reason)! + unique);
    exclusions.push({ reason, wordStart: start, wordEnd: end, spans: rangeSpans(document, words, start, end) });
  };
  if (exclusions.length > 10_000) throw new Error('The phrase settings produce too many exclusion ranges. No final score was produced.');
  // Character windows are scanned only within contiguous readable groups. Missing pages reset scope.
  const groups: Array<{ start: number; end: number; text: string; offsets: Map<number, number> }> = [];
  for (let start = 0; start < words.length;) {
    let end = start + 1; while (end < words.length && !words[end].breakBefore) end++;
    const offsets = new Map<number, number>(); let text = '';
    for (let segment = words[start].segmentIndex; segment <= words[end - 1].segmentIndex; segment++) {
      if (text) text += '\n';
      const value = document.segments[segment], cuts = value.flowBreaks;
      const from = cuts && segment === words[start].segmentIndex ? pdfFlowWindowBounds(value.text.length, cuts, words[start].start).start : 0;
      const to = cuts && segment === words[end - 1].segmentIndex ? pdfFlowWindowBounds(value.text.length, cuts, words[end - 1].end - 1).end : value.text.length;
      offsets.set(segment, text.length - from); text += value.text.slice(from, to);
    }
    groups.push({ start, end, text, offsets }); start = end;
  }
  const windows = (group: typeof groups[number], ranges: Array<[number, number]>, reason: ExclusionReason) => {
    // Ordered, disjoint windows make scanning linear rather than rescanning the full report per quote.
    let cursor = group.start;
    for (const [from, to] of ranges) {
      while (cursor < group.end && group.offsets.get(words[cursor].segmentIndex)! + words[cursor].end <= from) cursor++;
      const first = cursor;
      while (cursor < group.end && group.offsets.get(words[cursor].segmentIndex)! + words[cursor].start < to) cursor++;
      if (reason === 'paired-quotation' && cursor - first > 2000) { if (!warnings.includes('A paired quotation exceeds 2,000 words and was kept eligible for manual review.')) warnings.push('A paired quotation exceeds 2,000 words and was kept eligible for manual review.'); continue; }
      add(reason, first, cursor);
    }
  };
  if (policy.excludeQuotations) {
    let unpaired = false;
    for (const group of groups) {
      const ranges: Array<[number, number]> = []; let opening: { offset: number; close: string } | null = null;
      for (let index = 0; index < group.text.length; index++) {
        const char = group.text[index];
        if (group.text[index - 1] === '\\') continue;
        if (opening) { if (char === opening.close) { ranges.push([opening.offset + 1, index]); opening = null; } }
        else if ((char === '"' || char === '\u201c' || char === '\u00ab') && !/[\p{L}\p{N}\\]/u.test(group.text[index - 1] || '')) opening = { offset: index, close: char === '\u201c' ? '\u201d' : char === '\u00ab' ? '\u00bb' : '"' };
      }
      if (opening) unpaired = true;
      windows(group, ranges, 'paired-quotation');
    }
    warnings.push('Only paired double-quoted passages are excluded. This does not verify their citations or reuse permission.');
    if (unpaired) warnings.push('An opening quotation mark had no readable closing pair; its text was not excluded.');
  }
  if (policy.excludeBibliography) {
    let found = false;
    for (const group of groups) {
      const ranges: Array<[number, number]> = []; let opening: number | null = null;
      for (const match of group.text.matchAll(/[^\n]*(?:\n|$)/g)) {
        if (!match[0]) continue; const line = match[0].trim();
        if (/^(?:\d+(?:\.\d+)*[.)]?\s+)?(?:references|reference\s+list|bibliography)\s*:?$/i.test(line)) { if (opening === null) opening = match.index; found = true; }
        else if (opening !== null && (/^(?:appendix|appendices|chapter\s+(?:[1-5]|one|two|three|four|five))\b/i.test(line)
          || /^(?:\d+(?:\.\d+)*[.)]?\s+)?(?:introduction|background|literature review|methodology|methods|results|findings|discussion|conclusions?|recommendations?|work plan|budget)\s*:?$/i.test(line))) { ranges.push([opening, match.index]); opening = null; }
      }
      if (opening !== null) ranges.push([opening, group.text.length]);
      windows(group, ranges, 'reference-list');
    }
    warnings.push('Reference-list exclusion requires a separate readable heading and ends at a readable appendix/chapter heading or a page gap.');
    if (!found) warnings.push('No separate reference-list heading was found; no reference-list words were excluded.');
  }
  for (const template of policy.templates) {
    const pattern = comparisonWords([{ pageNumber: null, text: template.text }]).map(word => word.value);
    if (pattern.length < 8 || pattern.length > 2000) throw new Error('Each supplied template block needs 8 to 2,000 readable words. Nothing was silently excluded.');
    const prefix = new Uint32Array(pattern.length);
    for (let i = 1, matched = 0; i < pattern.length; i++) {
      while (matched > 0 && pattern[i] !== pattern[matched]) matched = prefix[matched - 1];
      if (pattern[i] === pattern[matched]) matched++; prefix[i] = matched;
    }
    for (let index = 0, matched = 0; index < words.length; index++) {
      if (words[index].breakBefore) matched = 0;
      while (matched > 0 && words[index].value !== pattern[matched]) matched = prefix[matched - 1];
      if (words[index].value === pattern[matched]) matched++;
      if (matched === pattern.length) { add('supplied-template', index + 1 - matched, index + 1); matched = prefix[matched - 1]; }
    }
  }
  if (policy.templates.length) warnings.push('Template exclusion uses only the complete supplied word sequences, not a general exemption for surrounding research text.');
  return { version: ORIGINALITY_SCORING_VERSION, policy, breakdown: reasons.map(reason => ({ reason, words: counts.get(reason)! })), warnings };
}

export function originalityReportIdentity(report: SuppliedSourceReport) {
  return (report.manuscript.sourceSha256 || '') + report.version + report.sources.map(source => source.sourceSha256 || source.id).join('')
    + report.minimumMatchWords + String(report.excludeStandardPhrases)
    + (report.scoring ? '|' + report.scoring.version + '|' + JSON.stringify(comparisonPolicySchema.parse(report.scoring.policy)) : '')
    + (report.matching ? '|' + JSON.stringify(report.matching) : '')
    + (report.pdfFlowVersion ? '|' + report.pdfFlowVersion : '')
    + ([report.manuscript, ...report.sources].some(document => document.pdfFlow) ? '|pdf-flow|' + JSON.stringify([report.manuscript, ...report.sources]
      .map(document => ({ flow: document.pdfFlow ?? null, breaks: document.segments.map(segment => segment.flowBreaks ?? null) }))) : '');
}
