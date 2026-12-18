import { openingProblems } from './literatureOpening';
import { sectionInstruction, localWordingAdvice } from './ugandaSectionGuide';
import { specificQuestionLines } from './researchFormulation';
import { regionalStyle, previewAdvice } from './regionalWriting';
import { getDocumentMarkingGuide } from '../data/markingGuide';
import { strictGuidelineRules, type ResearchDocumentType } from '../data/researchGuidelineRules';
import { extractResearchCitations } from './researchCitations';
import { sectionDraftBudget, draftParagraphs } from './sectionDraftBudgets';

// A rubric item may span multiple editor fields. Select only the relevant standards.
const criteria: Record<string, Record<string, string>> = {
  preliminaryPages: {
    titlePage: 'title-page', tableOfContents: 'table-of-contents', listOfTables: 'list-of-tables',
    definitions: 'key-terms', acronyms: 'abbreviations', abstract: 'abstract',
  },
  chapter1: {
    background: 'background', statementOfProblem: 'problem-statement', generalObjective: 'purpose',
    specificObjectives: 'objectives', researchQuestions: 'research-questions', justification: 'justification',
    significance: 'significance', scope: 'significance',
  },
  chapter2: { introduction: 'apa-citation', body: 'objective-based-literature literature-organization apa-citation' },
  chapter3: {
    studyDesign: 'study-design', studySetting: 'study-setting', studyPopulation: 'study-population',
    sampleSize: 'sample-size', samplingMethod: 'sampling', samplingProcedure: 'sampling',
    inclusionExclusion: 'inclusion exclusion', inclusionCriteria: 'inclusion', exclusionCriteria: 'exclusion',
    studyVariables: 'variables', researchInstruments: 'tools', dataCollection: 'tools',
    dataManagement: 'data-analysis', dataAnalysis: 'data-analysis', dataPresentation: 'data-analysis',
    qualityControl: 'quality-assurance', ethicalConsiderations: 'ethics', limitations: 'limitations',
    limitationsOfTheStudy: 'limitations', dissemination: 'dissemination',
  },
  chapter4: { demographicCharacteristics: 'results-interpretation', objectiveFindings: 'tables-figures' },
  chapter5: {
    discussionOfFindings: 'discussion-objectives comparison-literature problem-purpose-link',
    recommendations: 'recommendations', conclusions: 'conclusion', implicationsToNursingPractice: 'nursing-practice',
  },
  references: { content: 'reference-count' },
  appendices: {
    tools: 'instruments', ethicalRequirements: 'introduction-letter', informationSheets: 'consent-form',
    maps: 'maps-pictures', pictures: 'maps-pictures', similarityReport: 'similarity-report',
    budget: 'budget', workPlan: 'work-plan',
  },
};

const standardIndex = new Map(Object.entries({
  significance: 0, scope: 1, researchInstruments: 0, dataCollection: 1,
  dataManagement: 0, dataAnalysis: 1, dataPresentation: 2,
}));

function standards(section: string, component: string, type: ResearchDocumentType) {
  const ids = criteria[section]?.[component];
  const result = new Map<string, string[]>();
  if (typeof ids !== 'string') return result;
  const selected = ids.split(' ');
  const index = standardIndex.get(component);
  getDocumentMarkingGuide(type).flatMap(group => group.criteria)
    .filter(item => selected.includes(item.id))
    .forEach(item => {
      const rules = item.standards ?? [item.guidance];
      const relevant = component === 'titlePage' ? rules.slice(0, 2) : rules;
      result.set(item.id, index === undefined ? relevant : relevant.slice(index, index + 1));
    });
  return result;
}

function excluded(section: string, component: string, type: ResearchDocumentType) {
  return type === 'proposal'
    ? ['chapter4', 'chapter5'].includes(section) || ['abstract', 'dedication', 'acknowledgement', 'similarityReport'].includes(component)
    : ['budget', 'workPlan'].includes(component);
}

export function draftRules(section: string, component: string, type: ResearchDocumentType): string {
  if (excluded(section, component, type)) return 'Do not draft this component. UHPAB excludes it from this ' + type + '.';
  const budget = sectionDraftBudget(section, component);
  return [
    strictGuidelineRules(type),
    sectionInstruction(section,component),
    regionalStyle(component),
    'Write only the ' + type + ' component ' + section + '/' + component + '. Return its content without repeating the chapter or component heading. Keep required internal subheadings.',
    'Use direct, study-specific academic language. Avoid stock transitions, repeated openings, filler, duplicated ideas and commentary about writing.',
    budget && 'Target: ' + budget.target + '. Limit: ' + budget.maxWords + ' words and ' + budget.maxCharacters + ' characters (' + budget.basis + ').',
    budget?.layout,
    ...Array.from(standards(section, component, type).values()).flat().map(rule => 'Practice marking guide: ' + rule),
  ].filter(Boolean).join('\n');
}

function repetitive(text: string) {
  const sentences = new Set<string>();
  const starts = new Map<string, number>();
  let transitions = 0;
  for (const sentence of text.toLowerCase().split(/[.!?\n]+/)) {
    const words = sentence.match(/[a-z0-9']+/g) ?? [];
    if (words.length < 4) continue;
    const key = words.join(' ');
    if (sentences.has(key)) return true;
    sentences.add(key);
    if (/^(furthermore|moreover|additionally|in addition|it is (important|worth) to note|it is worth noting|in conclusion)\b/.test(key)) transitions++;
    const start = words.slice(0, 3).join(' ');
    const count = (starts.get(start) ?? 0) + 1;
    if (count >= 3) return true;
    starts.set(start, count);
  }
  return transitions >= 3;
}

const gap = /\b(gap|unknown|unclear|unresolved|limited|little|few|lack|not yet|not known|insufficient|scarce|remains?|despite)\b/i;
const rationale = /\b(because|since|allow\w*|enabl\w*|appropriate|suit\w*|permit\w*|to (?:assess|estimate|measure|capture|explore|determine))\b/i;

// Look for observable clues, not scores or proof of compliance.
export function reviewDraft(section: string, component: string, type: ResearchDocumentType, text: string): string[] {
  if (excluded(section, component, type)) return ['Leave this section out of your ' + type + '.'];
  const body = text.trim();
  if (!body) return ['Add your draft here before reviewing it.'];
  const notes: string[] = localWordingAdvice(section,component,body);
  const budget = sectionDraftBudget(section, component);
  const words = body.split(/\s+/).length;
  if (component === 'introduction' && section === 'chapter2') notes.push(...openingProblems(body));
  const lines = body.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (budget) {
    if (words > budget.maxWords || body.length > budget.maxCharacters) {
      notes.push('Your draft has ' + words + ' words and ' + body.length + ' characters. Aim for at most ' +
        budget.maxWords + ' words and ' + budget.maxCharacters + ' characters. Keep the essential evidence.');
    } else {
      const range = budget.target.match(/(\d+)-\d+ words/);
      if (component !== 'introduction' && range && words < Number(range[1])) notes.push('Check what may be missing: ' + budget.target + '. Avoid padding.');
    }
    const paragraphs=draftParagraphs(component);
    if (paragraphs && component!=='introduction' && lines.length>paragraphs.max && !/<table\b/i.test(body))
      notes.push('Drafting guide: '+paragraphs.label+'. Combine related points without removing evidence.');
    if (component === 'introduction') notes.push(...previewAdvice(section,body));
    if (component === 'introduction' && lines.length > 1)
      notes.push('Keep the chapter introduction to one short preview paragraph.');
    if (component === 'background' && lines.length < 4)
      notes.push('Aim for 4-6 focused paragraphs, moving from wider evidence to the local gap. Check the two-page limit after formatting.');
  }

  const label = component.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  const first = lines[0].replace(/^\d+(?:\.\d+)*[.)]?\s+/, '').replace(/:$/, '').toLowerCase();
  if (/^#{1,6}\s|^\*\*[^*]+\*\*$/.test(lines[0]) || /^chapter\s+(one|two|three|four|five|\d+)\b/i.test(first)
    || first === label || /^(background (of|to) the study|statement of the problem|problem statement|purpose of the study)$/.test(first))
    notes.push('Remove the opening heading. The editor supplies the chapter and section titles.');

  if (/^chapter/.test(section) || component === 'abstract') {
    if (!['specificObjectives', 'researchQuestions'].includes(component) && repetitive(body))
      notes.push('Check for repeated sentences, openings or stock transitions. Combine duplicate points and lead with your evidence.');
    if (section === 'chapter3' && type === 'proposal' && /\b(was|were)\s+(?:\w+ly\s+)?(conducted|carried out|used|selected|collected|analysed|analyzed|recruited|administered|obtained|interviewed|employed)|\b(this study|we|the researcher) (used|collected|selected|employed)\b/i.test(body))
      notes.push('Use future tense for your planned methods, for example "data will be collected". Keep past tense for earlier studies.');
    if (type === 'report' && (['chapter3', 'chapter4'].includes(section) || component === 'abstract') && /\bwill\s+(be|use|collect|analyse|analyze|select|include|recruit|conduct|present)\b/i.test(body))
      notes.push('Describe completed methods and findings in past tense. Keep future wording only for actions still planned.');
  }

  const rules = standards(section, component, type);
  const check = (index: number, criterion?: string) => {
    const group = criterion ? rules.get(criterion) : rules.values().next().value;
    const rule = group?.[index];
    if (rule) notes.push('Check this marking point: ' + rule);
  };
  const cited = () => extractResearchCitations(body).length > 0;
  switch (component) {
    case 'abstract':
      if (cited()) notes.push('Remove citations from the abstract.');
      if (['introduction|background', 'methods?|methodology', 'results?|findings?', 'conclusions?', 'recommendations?', 'implications?']
        .some(pattern => !new RegExp('^(?:' + pattern + ')\\b', 'im').test(lines.join('\n'))))
        notes.push('Check the abstract subheadings: background including purpose, methods, findings, conclusions, recommendations and implications for health practice.');
      break;
    case 'background':
      if (!cited()) check(1);
      if (!gap.test(body)) check(2);
      break;
    case 'statementOfProblem':
      if (!cited()) check(1);
      if (!gap.test(body)) check(2);
      break;
    case 'generalObjective':
      if (!/^to\s/i.test(body) || /[.!?]\s+[A-Z]/.test(body)) check(0);
      break;
    case 'specificObjectives':
      if (lines.length < 2 || lines.length > 3 || lines.some(line => !/^(?:[-*•]|\d+[.)])?\s*to\s+/i.test(line))) check(0);
      break;
    case 'researchQuestions': {
      const questions = specificQuestionLines(body);
      if (questions.length < 2 || questions.length > 3 || questions.some(line => !line.endsWith('?'))) check(0);
      break;
    }
    case 'scope': {
      const labels = [...body.matchAll(/\b(content|geographical|time) scope\s*:/gi)].map(m=>m[1].toLowerCase());
      if (labels.length && labels.join(',') !== 'content,geographical,time') notes.push('Check the suggested order: Content scope, Geographical scope, Time scope. Include each boundary once.');
      if (!/\b(?:19|20)\d{2}\b|\b(?:days?|weeks?|months?|years?|terms?|semesters?)\b/i.test(body)) notes.push('Check that the research period is clear. Do not use the submission date as the study period.');
    }
      break;
    case 'introduction':
      if (section === 'chapter2' && !cited()) check(0);
      break;
    case 'body':
      if (section === 'chapter2') {
        if (!cited()) check(0, 'apa-citation');
        if (!/\b(however|whereas|similar\w*|contrast\w*|compar\w*|unlike|differ\w*|consistent|both|while)\b/i.test(body)) check(0, 'literature-organization');
        if (!gap.test(body)) check(1, 'literature-organization');
      }
      break;
    case 'studyDesign':
      if (!/cross[- ]sectional|cohort|case[- ]control|experimental|longitudinal|case study|phenomenolog|ethnograph|descriptive|grounded theory|trial|correlational/i.test(body)) check(0);
      if (!rationale.test(body)) check(1);
      break;
    case 'studySetting':
      if (!rationale.test(body)) check(1);
      break;
    case 'sampleSize':
      if (!/\d|saturation|census/i.test(body)) check(1);
      break;
    case 'ethicalConsiderations':
      if (![/consent/i, /confidential|privacy|anonym/i, /permission|approv|clearance/i, /withdraw/i].every(signal => signal.test(body))) check(0);
      break;
    case 'demographicCharacteristics':
      if (!/\d/.test(body) || !/%|percent/i.test(body)) check(0);
      break;
    case 'objectiveFindings':
      if (!/\d|theme|participant|respondent/i.test(body)) check(2);
      break;
    case 'discussionOfFindings':
      if (!cited()) check(0, 'comparison-literature');
      break;
    case 'recommendations':
      if (!/\b(should|must|need to|recommend\w*|could)\b/i.test(body)) check(0);
      break;
    case 'content':
      if (section === 'references' && new Set(lines.map(line => line.toLowerCase())).size < 20) check(0);
      break;
    default:
      if (words < 10) check(0);
  }
  return notes;
}
