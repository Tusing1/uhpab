import type { MarkingCriterion, MarkingGuideSection } from '@/data/markingGuide';
import type { ExtractedDocumentChunk, ExtractedDocumentText } from '@/lib/documentTextExtraction';
import type { RubricCriterionScore, RubricScore } from './types';

import {referenceDate} from '@/lib/researchCitations';
import {recruitmentChecks} from '@/lib/proposalSafeguards';
export const STRUCTURAL_ENGINE_VERSION = 'local-structure-substantive-5';
const reviewPoints:Record<string,string>={
  'problem-statement':'Match the numerical evidence to the actual outcome and denominator. Distinguish other sites from local evidence and explain the consequences.',
  'objective-based-literature':'Map findings to each objective. Distinguish direct measurements from indirect evidence and explain disagreement.',
  'sample-size':'Recalculate the completion target, response allowance and invitations separately.',
  sampling:'Check eligible numbers, allocations, selection, refusals and shortfalls against the planned sample.',
  variables:'Match indicators to objectives and check separate definitions for each outcome.',
  'data-analysis':'State valid denominators and how uncertain, missing and sparse observations will be handled.',
  instruments:'Compare each question and observation with the methods, including any session log and anonymous linking codes.',
  'consent-form':'Check withdrawal, independent contacts, permitted record use and separation of consent from data.',
  'introduction-letter':'Confirm stage requirements and inspect original permissions. A draft request is not an approval.',
  'maps-pictures':'Inspect the actual labelled image, its source and privacy. A link does not establish what is printed.',
  'work-plan':'Confirm that required permission precedes the pretest and fieldwork. Compare the collection window with the scope.',
  budget:'Reconcile copies, form pages, field support, language checks, in-kind contributions and totals with the methods.',
};

const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const headingNames: Record<string, string[]> = {
  background: ['background', 'background of the study', 'background to the study'],
  'problem-statement': ['problem statement', 'statement of the problem'],
  purpose: ['purpose', 'purpose of the study', 'aim of the study', 'purpose of the study or general objective'],
  objectives: ['objectives', 'research objectives', 'general objective', 'specific objectives'],
  'research-questions': ['research questions', 'study questions'],
  justification: ['justification', 'rationale', 'justification of the study'],
  significance: ['significance', 'significance of the study', 'scope of the study'],
  'objective-based-literature': ['literature review', 'review of literature'],
  'literature-organization': ['literature review', 'review of literature'],
  'apa-citation': ['literature review', 'review of literature'],
  'tables-figures': ['results', 'findings', 'data presentation'],
  'results-interpretation': ['results', 'findings', 'interpretation of results'],
  'discussion-objectives': ['discussion', 'discussion of findings'],
  'comparison-literature': ['discussion', 'discussion of findings'],
  'problem-purpose-link': ['discussion', 'discussion of findings'],
  'list-of-tables': ['list of tables', 'list of figures', 'list of tables and figures', 'list of tables figures and pictures'],
  'title-page': ['title page'],
  'reference-count': ['references', 'bibliography'],
  'study-design': ['study design', 'research design'],
  'study-setting': ['study setting', 'study area', 'study site'],
  'study-population': ['study population', 'target population'],
  inclusion: ['inclusion criteria', 'inclusion and exclusion criteria'],
  exclusion: ['exclusion criteria', 'inclusion and exclusion criteria'],
  'sample-size': ['sample size', 'sample size determination'],
  sampling: ['sampling', 'sampling procedure', 'sampling method', 'sampling technique'],
  variables: ['variables', 'study variables', 'dependent variables', 'independent variables'],
  tools: ['data collection tools', 'data collection instruments', 'research instruments'],
  'quality-assurance': ['quality assurance', 'quality control', 'validity', 'reliability', 'validity and reliability'],
  'data-analysis': ['data analysis', 'data management', 'data management and analysis'],
  ethics: ['ethical considerations', 'ethics'],
  dissemination: ['dissemination', 'dissemination of findings', 'dissemination of results'],
  limitations: ['limitations', 'study limitations', 'limitations of the study'],
  conclusion: ['conclusion', 'conclusions'],
  recommendations: ['recommendations', 'recommendation'],
  'nursing-practice': ['nursing practice', 'implications for nursing practice', 'implications for practice', 'implications to health profession practice', 'implications for health profession practice'],
  'key-terms': ['definition of terms', 'operational terms', 'operational definitions', 'key terms'],
  abbreviations: ['abbreviations', 'acronyms', 'list of abbreviations', 'abbreviations acronyms', 'acronyms and abbreviations'],
  instruments: ['instrument', 'questionnaire', 'interview guide', 'data collection tools', 'research instruments'],
  'consent-form': ['consent form', 'consent', 'unsigned consent form', 'informed consent form', 'participant consent form', 'ethical requirements'],
  'work-plan': ['work plan', 'workplan'],
  budget: ['budget', 'study budget', 'proposed budget'],
};
const chapterCriteria: Record<string, string[]> = {
  literature: ['objective-based-literature', 'literature-organization', 'apa-citation'],
  results: ['tables-figures', 'results-interpretation'],
  discussion: ['discussion-objectives', 'comparison-literature', 'problem-purpose-link'],
};
const placeholder = /\b(?:placeholder|to be (?:added|completed|inserted|written)|insert (?:here|text|content)|coming soon|not yet (?:available|completed)|tbd|todo|lorem ipsum)\b|\[(?:insert|add|write|your)\b/i;
const overview = /^(?:this|the)\s+(?:chapter|section|report|proposal)\s+(?:presents|covers|outlines|contains|includes|discusses|provides|will\b)/i;
const contentsEntry = /\.{2,}\s*(?:\d+|[ivxlcdm]+)\s*$|\s{2,}(?:\d+|[ivxlcdm]+)\s*$/i;
const cleanHeading = (line: string) => normalize(line.replace(/^\s*(?:chapter\s+(?:one|two|three|four|five|\d+)\s*[:.-]?|\d+(?:\.\d+)*[.)]?|appendix\s+[a-z0-9]+\s*[:.-]?)\s*/i, ''));
type Block = { heading: string; lines: string[]; pageNumber: number | null; bodyPageNumber?: number | null };

function blocksFor(chunks: ExtractedDocumentChunk[], criteria: MarkingCriterion[]): Block[] {
  const names = new Set(criteria.flatMap(criterion => headingNames[criterion.id] ?? criterion.keywords).map(normalize));
  const blocks: Block[] = [];
  let current: Block | undefined;
  for (const chunk of chunks) {
    for (const raw of chunk.text.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      const heading = cleanHeading(line);
      const isHeading = !contentsEntry.test(raw) && !/[?;]$/.test(line) && (
        names.has(heading) || /^\d+(?:\.\d+)+[.)]?\s+[a-z][a-z /&-]{1,100}:?$/i.test(line) ||
        /^chapter\s+(?:one|two|three|four|five|\d+)\b/i.test(line) ||
        /^(?:introduction|abstract|table of contents|list of .+|references|bibliography|appendices|appendix\s+\w+):?$/i.test(line)
      );
      if (isHeading) {
        current = { heading, lines: [], pageNumber: chunk.pageNumber };
        blocks.push(current);
      } else {
        if (!current) {
          current = { heading: '', lines: [], pageNumber: chunk.pageNumber };
          blocks.push(current);
        }
        if (!current.lines.length) current.bodyPageNumber = chunk.pageNumber;
        current.lines.push(line);
      }
    }
  }
  return blocks;
}

const substantiveLines = (block: Block) => block.lines.filter(line =>
  !placeholder.test(line) && !overview.test(line) && !contentsEntry.test(line) && /[a-z]/i.test(line)
);

// Count distinct author/year/title entries, not every year or in-text citation.
export function countStructuralReferences(text: string): number {
  const entries = new Set<string>();
  const pattern = /^\s*(?:\[?\d+[\].)]?\s+)?(\p{L}[\p{L}\p{M} '’&.,-]{2,650}?)\s*\(?(?:19|20)\d{2}[a-z]?\)?\.\s+(.{12,})$/iu;
  // PDF line endings can fall between the last author, date and title.
  // Never attach a new dated entry or a URL as the missing title.
  const lines=text.split(/\r?\n/).map(line=>line.trim());
  for (let i=0;i<lines.length;i++) {
    let line=lines[i];
    if(!line||placeholder.test(line))continue;
    const next=lines[i+1]||'';
    if(!referenceDate.test(line) && /^[\p{L}][\p{L}\p{M} '’&.,-]+,\s*\p{Lu}\.$/u.test(line) &&
        /^\((?:19|20)\d{2}[a-z]?\)\./i.test(next))line+=' '+lines[++i];
    const dated=line.match(referenceDate);
    if(dated && line.slice(dated[0].length).trim().length<12){
      const continuation=lines[i+1]||'';
      if(continuation && !referenceDate.test(continuation) && !pattern.test(continuation) &&
          !/^(?:https?:|doi:|\d+$)/i.test(continuation) && !placeholder.test(continuation))
        line+=' '+continuation;
    }
    if (pattern.test(line) || (dated && line.slice(dated[0].length).trim().length>=12)) entries.add(normalize(line));
  }
  return entries.size;
}

function criterionEvidence(criterion: MarkingCriterion, sectionId: string, blocks: Block[]): RubricCriterionScore {
  const names = (headingNames[criterion.id] ?? criterion.keywords).map(normalize);
  let matching = blocks.filter(block => names.includes(block.heading));
  if (chapterCriteria[sectionId]?.includes(criterion.id)) {
    matching = blocks.filter(block => !/^(?:conclusion|conclusions|recommendations|nursing practice)$/.test(block.heading));
  }
  if (criterion.id === 'title-page') matching = blocks.filter(block => !block.heading || block.heading === 'title page');
  const heading = matching.find(block => block.heading);
  const candidates = matching.map(block => ({ block, lines: substantiveLines(block) }));
  const body = candidates.flatMap(item => item.lines).join('\n');
  let supported = body.split(/\s+/).filter(Boolean).length >= 12;
  let diagnostic: string | undefined;

  if (criterion.id === 'table-of-contents' || criterion.id === 'list-of-tables') {
    const entries = matching.flatMap(block => block.lines).filter(line => !placeholder.test(line) && /[a-z].*\s(?:\d+|[ivxlcdm]+)\s*$/i.test(line));
    supported = entries.length >= 2;
    diagnostic = supported ? `${entries.length} listed entries with page-number cues; page correspondence is not verified.` : undefined;
  } else if (criterion.id === 'reference-count') {
    const count = countStructuralReferences(body);
    supported = count >= 20;
    diagnostic = `Detected ${count} distinct reference-like entries; at least 20 required. ${supported ? 'Count cue only; reference validity is not verified.' : 'Minimum requirement not verified.'}`;
  } else if (criterion.id === 'consent-form') {
    supported = supported && /\b(?:consent|voluntary|agree to participate)\b/i.test(body);
  } else if (criterion.id === 'inclusion' || criterion.id === 'exclusion') {
    const cue = criterion.id === 'inclusion' ? /\b(?:eligible|includ\w*|inclusion|must be)\b/i : /\b(?:ineligible|exclud\w*|exclusions?|not eligible)\b/i;
    supported = candidates.some(({block,lines}) => {
      const text = lines.join(' ');
      return text.split(/\s+/).length >= 12 && (block.heading !== 'inclusion and exclusion criteria' || cue.test(text));
    });
  } else if (criterion.id === 'objectives') {
    supported = /\bto (?:determine|assess|identify|establish|examine|evaluate|find out)\b.{12,}/i.test(body);
  } else if (criterion.id === 'research-questions') {
    supported = /\b(?:what|which|how|why|to what extent)\b[^?]{12,}\?/i.test(body);
  } else if (criterion.id === 'abbreviations') {
    supported = candidates.flatMap(item => item.lines).some(line => /^[A-Z][A-Z0-9]{1,10}\s*[:=-]\s*[a-z].{5,}/i.test(line));
  } else if (criterion.id === 'title-page') {
    supported = supported && /\b(?:submitted|partial fulfilment|diploma|certificate|degree)\b/i.test(body) && /\b(?:candidate|student|HTIN|registration)\b/i.test(body);
  } else if (criterion.id === 'introduction-letter' || criterion.id === 'apa-format' || criterion.id === 'similarity-report' || criterion.id === 'maps-pictures') {
    // Text cannot establish visual formatting or the contents of image attachments.
    supported = false;
  }

  const evidence = candidates.find(item => item.lines.length);
  const message = supported
    ? 'Substantive text candidate identified in the relevant section. Requirement and academic quality are not verified.'
    : heading
      ? 'Heading cue only; substantive evidence for this requirement is not verified. Inspect the original, including unreadable material.'
      : 'No criterion-specific substantive evidence identified. Absence is not established; inspect the original, including unreadable material.';
  return {
    id: criterion.id, label: criterion.label, marks: criterion.marks,
    awarded: 0, status: 'missing', assessmentState: 'unassessable',
    guidance: message, missing: [message],
    evidenceSnippet: diagnostic ?? (supported ? body.replace(/\s+/g, ' ').slice(0, 320) : undefined),
    pageNumber: evidence?.block.bodyPageNumber ?? heading?.pageNumber ?? null,
    found: supported ? [diagnostic ?? body.replace(/\s+/g, ' ').slice(0, 320)] : [],
    improvements: [reviewPoints[criterion.id] || 'Inspect the original section before academic assessment.'],
  };
}

export function buildStructuralChecklist(
  extracted: ExtractedDocumentText | null,
  guide: MarkingGuideSection[],
  relevantChunks: (extracted: ExtractedDocumentText | null, sectionId: string) => ExtractedDocumentChunk[],
): RubricScore {
  return {
    awarded: 0, total: guide.reduce((sum, section) => sum + section.marks, 0),
    rubricVersion: STRUCTURAL_ENGINE_VERSION, assessmentMode: 'structural', provisional: true,
    sections: guide.map(section => {
      const blocks = blocksFor(relevantChunks(extracted, section.id), section.criteria);
      const sampleText=(id:string)=>blocks.filter(block=>headingNames[id].includes(block.heading)).flatMap(b=>b.lines).join(' ');
      const warnings=section.id==='methodology' ? recruitmentChecks(sampleText('sample-size'),sampleText('sampling')) : [];
      return {
        id: section.id, title: section.title, marks: section.marks, awarded: 0,
        criteria: section.criteria.map(criterion => {
          const item=criterionEvidence(criterion, section.id, blocks);
          if(criterion.id==='sample-size' && warnings.length){
            item.improvements=warnings;
            item.missing=warnings;
            item.guidance=warnings.join(' ');
            item.found=[];
          }
          return item;
        }),
      };
    }),
  };
}
