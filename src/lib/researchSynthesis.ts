import { academicEvidence } from './academicEvidence';
import { citationByline } from './sourceReview';
import { extractResearchCitations, researchCitationKey } from './researchCitations';
import { objectiveKey, type ReviewGroup } from './literatureNotes';
import { currentAnalysis, isSimulatedResponseData, type Finding } from './responseAnalysis';

type Chapters = Record<string, any>;
const prompts = {
  implicationsToNursingPractice: 'How could your professional team use this finding? Distinguish a possible application from a demonstrated benefit.',
  objectiveFindings: '',
  discussionOfFindings: 'How does this result compare with a study you checked in Chapter Two? Cite it and explain the limits of the comparison.',
  conclusions: 'What does this finding establish for the objective? Stay within the sample and avoid new figures or causal claims.',
  recommendations: 'Which practical action follows from this finding? Name who could take it, why, and how progress could be checked.',
};
type Stage = keyof typeof prompts;

export function synthesisStage(section: string, component: string): Stage | null {
  if (section === 'chapter4' && component === 'objectiveFindings') return component;
  if (section === 'chapter5' && (component === 'discussionOfFindings' ||
      component === 'conclusions' || component === 'recommendations' || component === 'implicationsToNursingPractice')) return component;
  return null;
}

const line = (value: unknown) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
const plain = (value: string) => !!line(value) && !/<\/?[a-z][^>]*>|\[\[|\[(?:insert|add|verify|enter|provide|replace)\b/i.test(value);

export function paragraphs(value: unknown) {
  if (typeof value !== 'string') return [];
  return value.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(?:p|div|li|h[1-6])\b[^>]*>/gi, '\n')
    .replace(/<\/(?:p|div|li|h[1-6])>|<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '')
    .replace(/&nbsp;|&#160;/gi, ' ').replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&amp;/gi, '&')
    .split(/\r?\n/).map(line).filter(Boolean);
}

function heading(finding: Finding) {
  return 'Objective ' + finding.number + ': ' + line(finding.measure);
}

export function selectedSentence(f:Finding,label:string,simulation:boolean){
  const row=f.rows.find(r=>r.label===label);
  if(!row)throw Error('Choose a current response for '+f.code+'.');
  const excluded=[f.missing&&f.missing+' missing',f.skipped&&f.skipped+' skipped by design'].filter(Boolean);
  return f.code+': “'+f.measure+'” The response “'+label+'” accounted for '+row.frequency+
    ' of '+f.valid+' valid '+(simulation?'simulated ':'')+'responses ('+row.percentage+'%).'+
    (excluded.length?' Exclusions: '+excluded.join('; ')+'.':'');
}

// A report assembled as a whole has one heading per objective, not per item.
// Require the exact code, question, numbers and placement under that objective.
function assembledPassage(blocks:string[],f:Finding,simulation:boolean){
  const start=blocks.indexOf('Objective '+f.number+': '+line(f.objective));
  if(start<0)return '';
  const end=blocks.findIndex((v,i)=>i>start&&/^Objective \d+:/.test(v));
  const matches=blocks.slice(start+1,end<0?undefined:end).filter(p=>p.startsWith(f.code+': '));
  if(matches.length!==1)return '';
  const valid=[f.code+': '+f.measure+' '+resultSentence(f),...f.rows.map(r=>selectedSentence(f,r.label,simulation))];
  return valid.includes(matches[0])?matches[0]:'';
}

function hasSupport(blocks: string[], finding: Finding) {
  // Require a complete passage, not scattered figures or another objective's summary.
  const title = heading(finding);
  const summary = line(finding.summary);
  const legacy = 'Objective ' + finding.number + ' — ' + line(finding.measure) + '. ' + summary;
  return blocks.some((block, i) => block === legacy || block === title + ' ' + summary ||
    (block === title && (blocks[i + 1] === summary || blocks[i+1] === resultSentence(finding))));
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
  const literature = stage === 'discussionOfFindings' ? paragraphs(chapters.chapter2?.body).join(' ') : '';
  const simulated=isSimulatedResponseData(chapters);
  return currentAnalysis(chapters).filter(f => plain(f.measure) && plain(f.summary) &&
    plain(f.objective) && f.valid > 0 && f.valid + f.missing === f.total).map(f => {
    const reported=assembledPassage(blocks,f,simulated);
    const supported = !!reported||hasSupport(blocks, f);
    const conflict = blocks.some((b,i) => b === heading(f) && blocks[i+1] !== line(f.summary) && blocks[i+1] !== resultSentence(f));
    const blocked = conflict ? 'A different passage already uses this heading in Chapter Four. Reconcile it with the current table before drafting.' : stage === 'objectiveFindings'
      ? (supported ? 'This result is already in Chapter Four.' : '')
      : (supported ? '' : 'Add the current result for this measure to Chapter Four and save it first.');
    return {
      stage, code: f.code, number: f.number, objective: f.objective, title: heading(f),
      summary: reported||line(f.summary), reported, prompt: prompts[stage], blocked,
      notes: stage === 'discussionOfFindings' && supported ? discussionNotes(chapters, f.objective) : [],
      existing, finding: f, literature, supported: supported && !conflict,
    };
  });
}

export type SynthesisPreview = ReturnType<typeof synthesisPreviews>[number];

export type DraftInputs = {
  source?: number; comparison?: string; interpretation?: string;
  actor?: string; action?: string; method?: string; timing?: string;
  application?: string; limit?: string;
};

export function noteCitation(p: SynthesisPreview, index: number) {
  const note = p.notes[index];
  const parts = note?.reference.match(/^([^()]+)\(((?:19|20)\d{2}[a-z]?)\)/);
  if (!parts) return '';
  const author = citationByline(parts[1]) || (/^[\p{L} '\u2019-]+$/u.test(parts[1]) ? parts[1].trim() : '');
  const key = researchCitationKey(author, parts[2]);
  if (!author || !extractResearchCitations(p.literature).some(c => c.key === key)) return '';
  return '(' + author + ', ' + parts[2] + ')';
}

const sentence = (v: string) => /[.!?]$/.test(v) ? v : v + '.';
export function resultSentence(f: Finding) {
  const extra = [f.missing && f.missing + ' missing', f.skipped && f.skipped + ' skipped by design'].filter(Boolean);
  const qualifier = extra.length ? ' Exclusions: ' + extra.join('; ') + '.' : '';
  if (!f.rows.length) {
    const stats = f.summary.match(/\. Mean ([^,]+), median ([^,]+), range (.+?)\.(?: Skipped by design: \d+\.)?$/);
    if (!stats) return f.summary;
    return 'Across ' + f.valid + ' valid responses, the mean was ' + stats[1] + ', the median was ' + stats[2] +
      ' and the range was ' + stats[3] + '.' + qualifier;
  }
  const max = Math.max(...f.rows.map(r => r.frequency));
  const leaders = f.rows.filter(r => r.frequency === max);
  const labels = leaders.map(r => '“' + r.label + '”').join(', ');
  const label = leaders.length > 1 ? labels + ' were tied as the most frequent responses, each selected by ' :
    labels + ' was the most frequent response, selected by ';
  return label + max + ' of ' + f.valid + ' respondents with valid answers (' + leaders[0].percentage + '%).' + qualifier;
}

// Only the reviewed distribution is inferred. The student supplies the comparison,
// interpretation and practical decisions, not the software.
export function guidedDraft(p: SynthesisPreview, fields: DraftInputs = {}) {
  if (p.blocked) return '';
  if (p.stage === 'objectiveFindings') return p.title + '\n' + resultSentence(p.finding);
  const value = (k: keyof DraftInputs) => line(fields[k]).replace(/\.$/, '');
  const ready = (...keys: (keyof DraftInputs)[]) => keys.every(k => plain(value(k)) && /[\p{L}]/u.test(value(k)));
  const facts = p.reported||resultSentence(p.finding);
  let body = '';
  if (p.stage === 'discussionOfFindings') {
    const index = fields.source ?? -1;
    const cite = noteCitation(p, index);
    if (!cite || !ready('comparison','interpretation')) return '';
    body = p.notes[index].finding.replace(/\.$/, '') + ' ' + cite + '. ' +
      sentence(value('comparison')) + ' ' + sentence(value('interpretation'));
  } else if (p.stage === 'recommendations') {
    if (!ready('actor','action','method','timing')) return '';
    body = value('actor') + ' should ' + value('action') + ' by ' + value('method') + ' ' + sentence(value('timing'));
  } else if (p.stage === 'implicationsToNursingPractice') {
    if (!ready('application','limit')) return '';
    body = 'In this setting, the local team could ' + sentence(value('application')) + ' ' + sentence(value('limit'));
  } else if (fields.interpretation?.trim()) {
    if (!ready('interpretation')) return '';
    body = sentence(value('interpretation'));
  }
  // Keep the measured result in the discussion. The other sections answer
  // different questions and should not repeat the same statistical sentence.
  const passage = p.stage === 'discussionOfFindings' ? facts + ' ' + body : body || facts;
  return p.title + '\n' + passage;
}

export function existingPassage(p: SynthesisPreview) {
  if(p.stage==='discussionOfFindings'&&p.reported){
    const legacy=p.finding.measure+' '+resultSentence(p.finding);
    if(p.existing.includes(p.reported)||(p.reported===p.code+': '+legacy&&p.existing.includes(legacy)))return 'present';
  }
  const i = p.existing.indexOf(p.title);
  if (i < 0) return '';
  const paragraph = p.existing[i+1] || '';
  if (paragraph && !/^Objective \d+[: ]/.test(paragraph) &&
      p.stage !== 'objectiveFindings' && p.stage !== 'discussionOfFindings') return 'present';
  if (paragraph === p.summary || paragraph.startsWith(resultSentence(p.finding))) return 'present';
  return 'review';
}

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
