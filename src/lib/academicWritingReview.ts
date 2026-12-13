import { extractResearchCitations, parseResearchReferences } from './researchCitations';
import { editorialLiteralRanges, protectedEditorialLookup, preserveEditorialWording, explicitlyNegatedEditorialClaim } from './editorialPreservation';
import { writingSourceContextSchema, writingSourceLabel, type WritingSourceContext } from './writingSourceContext';

export const ACADEMIC_WRITING_LEGACY_VERSION = 'contextual-editorial-review-1';
export const ACADEMIC_WRITING_VERSION = 'contextual-editorial-review-2';
export const EDITORIAL_UNCLOSED_LITERAL_WARNING = 'An opening quotation or code marker has no closing marker. Its remaining text was kept literal; check the original punctuation before reviewing that passage again.';
export const ACADEMIC_WRITING_VERSIONS = [ACADEMIC_WRITING_LEGACY_VERSION, ACADEMIC_WRITING_VERSION] as const;
export type AcademicWritingVersion = typeof ACADEMIC_WRITING_VERSIONS[number];
export type WritingReviewContext = { section?: string; referenceText?: string; referenceCoverage?: 'complete' | 'partial' | 'not-supplied'; sourceMatch?: WritingSourceContext };
export type EditorialIssue = {
  id: string; rule: string; start: number; end: number; before: string; replacement: string | null;
  category: 'Clarity' | 'Repetition' | 'Structure' | 'Evidence' | 'Citation' | 'Placeholder';
  title: string; reason: string;
};
export type AcademicWritingReview = {
  version: AcademicWritingVersion; id: string; sourceText: string; context: WritingReviewContext;
  issues: EditorialIssue[]; warnings: string[]; method: 'local-editorial-rules'; automaticallyApplied: false;
};
export type EditorialDecision = { reviewId: string; issueId: string; choice: 'accepted' | 'rejected' | 'pending'; sequence: number };
const hash = async (value: unknown) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value)))), byte => byte.toString(16).padStart(2, '0')).join('');
const capitalized = (original: string, replacement: string) => /^[A-Z]/.test(original) ? replacement[0].toUpperCase() + replacement.slice(1) : replacement;

export async function reviewAcademicWriting(sourceText: string, context: WritingReviewContext = {}, version: AcademicWritingVersion = ACADEMIC_WRITING_VERSION): Promise<AcademicWritingReview> {
  if (!ACADEMIC_WRITING_VERSIONS.includes(version)) throw new Error('This writing review version is not supported. Saved reviews were not changed.');
  if (typeof sourceText !== 'string' || !sourceText.trim() || sourceText.length > 2_000_000) throw new Error('Enter readable text within the local two-million-character review limit. No text was shortened.');
  if (typeof context !== 'object' || !context || Array.isArray(context)
    || Object.keys(context).some(key => !['section', 'referenceText', 'referenceCoverage', 'sourceMatch'].includes(key))
    || (context.section !== undefined && (typeof context.section !== 'string' || context.section.length > 500))
    || (context.referenceText !== undefined && (typeof context.referenceText !== 'string' || context.referenceText.length > 500_000))
    || (context.referenceCoverage !== undefined && !['complete', 'partial', 'not-supplied'].includes(context.referenceCoverage))
    || (context.sourceMatch !== undefined && !writingSourceContextSchema.safeParse(context.sourceMatch).success)) throw new Error('The writing review context is invalid.');
  const currentContext = structuredClone(context);
  const protectedRanges: Array<{ start: number; end: number }> = [];
  for (const pattern of [/"[^"\n]*"/g, /\u201c[^\u201d\n]*\u201d/g, /(?:^|[\s(])'[^'\n]+'(?=$|[\s).,;])/gm,
    /`[^`\n]*`/g, /https?:\/\/[^\s<>]+/g, /\([^()\n]*\)/g,
    /^(?:[ \t]*CHAPTER\b[^\n]*|[ \t]*\d+(?:\.\d+)*[.)]?[ \t]+[^\n]*)$/gim]) {
    for (const match of sourceText.matchAll(pattern)) protectedRanges.push({ start: match.index, end: match.index + match[0].length });
  }
  const referenceHeading = /^[ \t]*(?:references|bibliography)[ \t]*$/im.exec(sourceText);
  if (referenceHeading) {
    const remainder = sourceText.slice(referenceHeading.index + referenceHeading[0].length);
    const appendix = /^[ \t]*appendi(?:x|ces)\b/im.exec(remainder);
    protectedRanges.push({ start: referenceHeading.index, end: appendix ? referenceHeading.index + referenceHeading[0].length + appendix.index : sourceText.length });
  }
  if (/^(?:references|bibliography)$/i.test(context.section?.trim() ?? '')) protectedRanges.push({ start: 0, end: sourceText.length });
  const literals = version === ACADEMIC_WRITING_VERSION ? editorialLiteralRanges(sourceText) : { ranges: [], unclosed: false };
  protectedRanges.push(...literals.ranges);
  const protectedAt = protectedEditorialLookup(protectedRanges);
  const issues: EditorialIssue[] = [];
  const add = (rule: string, start: number, before: string, category: EditorialIssue['category'], title: string, reason: string, replacement: string | null = null, protect = true) => {
    const end = start + before.length;
    if (protect && protectedAt(start, end)) return;
    const id = `${rule}:${start}:${end}`;
    if (issues.some(issue => issue.id === id)) return;
    issues.push({ id, rule, start, end, before, replacement, category, title, reason });
    if (issues.length > 2000) throw new Error('This text contains more than 2,000 editorial issues. Review a chapter separately; no partial clean result was produced.');
  };
  const editRules = [
    { id: 'concise-purpose', pattern: /\bin order to\b/gi, replacement: 'to', reason: 'A shorter purpose phrase; the action and its conditions stay in place.' },
    { id: 'concise-explanation', pattern: /\bdue to the fact that\b/gi, replacement: 'because', reason: 'Shortens the explanation without adding a reason or changing the claim.' },
    { id: 'plural-findings', pattern: /\bfindings shows\b/gi, replacement: 'findings show', reason: 'Makes the verb agree with the plural subject.' },
    { id: 'plural-determiner', pattern: /\bthis findings\b/gi, replacement: 'these findings', reason: 'Makes the determiner agree with the plural noun.' },
  ];
  for (const rule of editRules) for (const match of sourceText.matchAll(rule.pattern)) {
    if (version === ACADEMIC_WRITING_VERSION && preserveEditorialWording(sourceText, rule.id, match.index, match[0])) continue;
    const replacement = version === ACADEMIC_WRITING_VERSION && match[0] === match[0].toUpperCase() ? rule.replacement.toUpperCase() : capitalized(match[0], rule.replacement);
    add(rule.id, match.index, match[0], 'Clarity', 'Optional wording edit', rule.reason, replacement);
  }
  const advisoryRules = [
    { id: 'placeholder', pattern: /\[(?:insert|add|enter|provide|TODO|TBD)[^\]\n]*\]|\b(?:TODO|TBD)\b|\[\.{3,}\]/gi,
      category: 'Placeholder', title: 'Unfinished study detail', reason: 'Complete this from the actual study or supplied source. A wording change cannot supply missing facts.' },
    { id: 'benefit-claim', pattern: /\b(?:will revolutioni[sz]e (?:healthcare|nursing)|guarantee(?:s|d)? (?:better|improved|positive) (?:patient |clinical )?outcomes|prove(?:s|d)? causation)\b/gi,
      category: 'Evidence', title: 'Strong claim needs evidence review', reason: 'Check whether the design and measured findings support this claim. Do not substitute a benefit the study did not measure.' },
    { id: 'citation-artifact', pattern: /\[oaicite:[^\]\n]*\]|\bturn\d+(?:search|view)\d+\b|\b(?:oai_citation|contentReference)\b/g,
      category: 'Citation', title: 'Unresolved citation artifact', reason: 'Replace this with a verified, traceable source citation if appropriate. Deleting a marker alone does not resolve source support.' },
  ] as const;
  for (const rule of advisoryRules) for (const match of sourceText.matchAll(rule.pattern)) {
    if (version === ACADEMIC_WRITING_VERSION && rule.id === 'benefit-claim' && explicitlyNegatedEditorialClaim(sourceText, match.index)) continue;
    add(rule.id, match.index, match[0], rule.category, rule.title, rule.reason);
  }
  for (const match of sourceText.matchAll(/\b(?:research has shown|studies have shown|experts agree)\b/gi)) {
    const end = sourceText.indexOf('\n\n', match.index), paragraph = sourceText.slice(Math.max(0, sourceText.lastIndexOf('\n\n', match.index)), end === -1 ? sourceText.length : end);
    if (!extractResearchCitations(paragraph).length) add('vague-attribution', match.index, match[0], 'Citation', 'Attribution needs review', 'Identify the research or experts supporting the statement. No source is invented or independently verified by this local check.');
  }
  const transitions = [...sourceText.matchAll(/(?:^|\n[ \t]*\n)([ \t]*)(Furthermore|Moreover|Additionally),/g)];
  if (transitions.length >= 3) for (const match of transitions) {
    const text = match[2] + ',', start = match.index + match[0].length - text.length;
    add('repeated-transition', start, text, 'Structure', 'Repeated paragraph openings', 'Several paragraphs use the same type of transition. Check each logical connection; a transition word alone is not evidence of authorship.');
  }
  const sentences = new Map<string, number>();
  // Consume unfinished lines/tails too, so a missing terminator cannot cause
  // quadratic rescanning. Only the legacy punctuation boundaries are reviewed.
  for (const match of sourceText.matchAll(/[^.!?\n]+(?:[.!?\n]|$)/g)) {
    const next = sourceText[match.index + match[0].length];
    if (!/[.!?]$/.test(match[0]) || (next !== undefined && !/[ \t\n]/.test(next))) continue;
    const before = match[0].trim(), start = match.index + match[0].indexOf(before);
    if (before.split(/\s+/).length < 8 || /^This chapter presents\b/i.test(before)) continue;
    const key = before.toLocaleLowerCase('en');
    const previous = sentences.get(key);
    if (previous !== undefined && start - previous < 1500) add('repeated-sentence', start, before, 'Repetition', 'Repeated sentence', 'This sentence occurs nearby. Check whether the repetition is intentional; no content is removed automatically.');
    sentences.set(key, start);
  }
  const warnings = ['Editorial suggestions only, not an AI-authorship detector, similarity check or marking-guide award. A pattern does not establish who wrote the text.',
    'No findings, references, approvals or missing evidence are generated. Review every proposed edit in context.'];
  if (context.referenceText?.trim() && context.referenceCoverage !== 'not-supplied') {
    const referenceKeys = new Set(parseResearchReferences(context.referenceText).map(reference => reference.key));
    for (const citation of extractResearchCitations(sourceText)) if (!referenceKeys.has(citation.key)) {
      let start = sourceText.indexOf(citation.text);
      while (start !== -1) {
        add('reference-alignment', start, citation.text, 'Citation', 'Reference alignment needs review',
          context.referenceCoverage === 'complete' ? 'This author-year form could not be aligned with the supplied reference list. Check names, year and the actual entry; this is not source-existence verification.'
            : 'This citation could not be aligned within the supplied reference fragment. The remaining list is unverified; do not assume the source is absent.', null, false);
        start = sourceText.indexOf(citation.text, start + citation.text.length);
      }
    }
  } else warnings.push('No readable reference list was supplied for alignment. Citation retention does not verify sources or factual support.');
  issues.sort((a, b) => a.start - b.start || a.end - b.end || a.rule.localeCompare(b.rule));
  if (literals.unclosed) warnings.push(EDITORIAL_UNCLOSED_LITERAL_WARNING);
  if (currentContext.sourceMatch) warnings.push(`Selected passage only. ${writingSourceLabel(currentContext.sourceMatch)} This review does not rerun or clear the original comparison.`);
  const id = await hash({ version, sourceText, context: currentContext });
  return { version, id, sourceText, context: currentContext, issues, warnings, method: 'local-editorial-rules', automaticallyApplied: false };
}

async function validated(review: AcademicWritingReview, decisions: readonly EditorialDecision[], currentSourceText: string) {
  if (!ACADEMIC_WRITING_VERSIONS.includes(review.version) || review.sourceText !== currentSourceText) throw new Error('The original text or review version changed. Review the current text before accepting edits.');
  const fresh = await reviewAcademicWriting(currentSourceText, review.context, review.version);
  if (review.id !== fresh.id || JSON.stringify(review.issues) !== JSON.stringify(fresh.issues)) throw new Error('The review or proposed edits changed. Nothing was applied.');
  const known = new Map(fresh.issues.map(issue => [issue.id, issue]));
  const latest = new Map<string, EditorialDecision>();
  if (decisions.length > 20_000) throw new Error('The decision history exceeds this local review limit.');
  decisions.forEach((decision, index) => {
    const issue = known.get(decision.issueId);
    if (decision.reviewId !== fresh.id || decision.sequence !== index + 1 || !issue || !['accepted', 'rejected', 'pending'].includes(decision.choice)
      || (decision.choice === 'accepted' && issue.replacement === null)) throw new Error('A decision does not belong to this exact review or is not an editable suggestion.');
    latest.set(decision.issueId, decision);
  });
  return { fresh, known, latest };
}

export async function renderAcceptedWriting(review: AcademicWritingReview, decisions: readonly EditorialDecision[], currentSourceText = review.sourceText) {
  const { fresh, latest } = await validated(review, decisions, currentSourceText);
  const accepted = fresh.issues.filter(issue => latest.get(issue.id)?.choice === 'accepted').sort((a, b) => a.start - b.start);
  for (let index = 1; index < accepted.length; index++) if (accepted[index].start < accepted[index - 1].end) throw new Error('Accepted edits overlap. Keep one change and review again.');
  let text = currentSourceText;
  for (const issue of [...accepted].reverse()) text = text.slice(0, issue.start) + issue.replacement! + text.slice(issue.end);
  return { text, accepted, rejected: fresh.issues.filter(issue => latest.get(issue.id)?.choice === 'rejected'),
    pending: fresh.issues.filter(issue => !latest.has(issue.id) || latest.get(issue.id)?.choice === 'pending'), decisions: decisions.map(decision => ({ ...decision })) };
}

export async function decideWritingSuggestion(review: AcademicWritingReview, decisions: readonly EditorialDecision[], issueId: string,
  choice: EditorialDecision['choice'], currentSourceText = review.sourceText): Promise<EditorialDecision[]> {
  await validated(review, decisions, currentSourceText);
  const next = [...decisions.map(decision => ({ ...decision })), { reviewId: review.id, issueId, choice, sequence: decisions.length + 1 }];
  await renderAcceptedWriting(review, next, currentSourceText);
  return next;
}
