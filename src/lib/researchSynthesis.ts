import { academicEvidence } from './academicEvidence';
import { objectiveKey, type ReviewGroup } from './literatureNotes';
import { currentAnalysis, type Finding } from './responseAnalysis';

type Chapters = Record<string, any>;
const prompts = {
  objectiveFindings: '',
  discussionOfFindings: 'How does this result compare with a study you checked in Chapter Two? Cite it and explain the limits of the comparison.',
  conclusions: 'What does this finding establish for the objective? Stay within the sample and avoid new figures or causal claims.',
  recommendations: 'Which practical action follows from this finding? Name who could take it, why, and how progress could be checked.',
};
type Stage = keyof typeof prompts;

export function synthesisStage(section: string, component: string): Stage | null {
  if (section === 'chapter4' && component === 'objectiveFindings') return component;
  if (section === 'chapter5' && (component === 'discussionOfFindings' ||
      component === 'conclusions' || component === 'recommendations')) return component;
  return null;
}

const line = (value: unknown) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
const plain = (value: string) => !!line(value) && !/<\/?[a-z][^>]*>|\[\[|\[(?:insert|add|verify|enter|provide|replace)\b/i.test(value);

function paragraphs(value: unknown) {
  if (typeof value !== 'string') return [];
  return value.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<\/(?:p|div|li|h[1-6])>|<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '')
    .replace(/&nbsp;|&#160;/gi, ' ').replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&amp;/gi, '&')
    .split(/\r?\n/).map(line).filter(Boolean);
}

function heading(finding: Finding) {
  return 'Objective ' + finding.number + ': ' + line(finding.measure);
}

function hasSupport(blocks: string[], finding: Finding) {
  // Require a complete passage, not scattered figures or another objective's summary.
  const title = heading(finding);
  const summary = line(finding.summary);
  const legacy = 'Objective ' + finding.number + ' — ' + line(finding.measure) + '. ' + summary;
  return blocks.some((block, i) => block === legacy || block === title + ' ' + summary ||
    (block === title && blocks[i + 1] === summary));
}

function discussionNotes(chapters: Chapters, objective: string) {
  const groups: ReviewGroup[] = Array.isArray(chapters._literatureNotes) ? chapters._literatureNotes : [];
  const matches = groups.filter(group => objectiveKey(line(group?.objective)) === objectiveKey(objective));
  if (matches.length !== 1 || !Array.isArray(matches[0].findings)) return [];
  // Validate each link in isolation: a valid reference elsewhere must not rescue a stale note.
  return matches[0].findings.flatMap(row => {
    if (!plain(row?.finding) || !plain(row?.location)) return [];
    const evidence = academicEvidence({
      chapter1: { specificObjectives: objective }, references: chapters.references,
      _sourcesLibrary: chapters._sourcesLibrary, _literatureNotes: [{ objective, findings: [row] }],
    }, 'chapter2', 'body');
    if (evidence.allowed.length !== 1) return [];
    return [{ finding: line(row.finding), location: line(row.location), reference: evidence.allowed[0] }];
  });
}

export function synthesisPreviews(chapters: Chapters, section: string, component: string) {
  const stage = synthesisStage(section, component);
  if (!stage) return [];
  const four = chapters.chapter4;
  const blocks = paragraphs(line(four?.objectiveFindings) ? four.objectiveFindings : four?.results);
  const existing = stage === 'objectiveFindings' ? blocks : paragraphs(chapters[section]?.[component]);
  return currentAnalysis(chapters).filter(f => plain(f.measure) && plain(f.summary) &&
    plain(f.objective) && f.valid > 0 && f.valid + f.missing === f.total).map(f => {
    const supported = hasSupport(blocks, f);
    const blocked = stage === 'objectiveFindings'
      ? (supported ? 'This result is already in Chapter Four.' : '')
      : (supported ? '' : 'Add the current result for this measure to Chapter Four and save it first.');
    return {
      stage, code: f.code, number: f.number, objective: f.objective, title: heading(f),
      summary: line(f.summary), prompt: prompts[stage], blocked,
      notes: stage === 'discussionOfFindings' && supported ? discussionNotes(chapters, f.objective) : [],
      existing,
    };
  });
}

export type SynthesisPreview = ReturnType<typeof synthesisPreviews>[number];

export function synthesisText(preview: SynthesisPreview, studentText = '') {
  if (preview.blocked || (preview.prompt && !plain(studentText))) return '';
  const parts = [preview.title];
  if (preview.stage === 'objectiveFindings' || preview.stage === 'discussionOfFindings') parts.push(preview.summary);
  if (preview.prompt) parts.push(line(studentText));
  return parts.join('\n');
}

export function alreadyAppended(preview: SynthesisPreview, text: string) {
  const lines = text.split('\n');
  return !!text && preview.existing.some((_, i) => lines.every((part, j) => preview.existing[i + j] === part));
}
