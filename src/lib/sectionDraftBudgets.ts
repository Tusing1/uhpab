import { previewPrompt, previews } from './regionalWriting';
export const SECTION_BUDGET_VERSION = 'regional-drafting-7';
// Drafting defaults, not examiner allocations. Do not count tables as paragraphs.
const paragraphLimits: Record<string, [number,number]> = {
  introduction:[1,1], background:[4,6], statementOfProblem:[2,3],
  justification:[1,2], significance:[1,2], scope:[3,3],
  studyDesign:[1,1], studySetting:[1,2], studyPopulation:[1,1],
  samplingMethod:[1,3], dataCollection:[1,3], dataManagement:[1,3],
  qualityControl:[1,2], ethicalConsiderations:[1,2], limitations:[1,2], dissemination:[1,1],
};
export function draftParagraphs(component:string,section?:string) {
  if (section==='chapter2' && component==='introduction') return;
  const bounds=paragraphLimits[component];
  if (!bounds) return;
  const [min,max]=bounds;
  return {min,max,label:(min===max?String(max):min+'-'+max)+' paragraph'+(max===1?'':'s')};
}
export type SectionDraftBudget = { maxWords: number; maxCharacters: number; target: string; basis: 'drafting guidance' | 'guideline word limit'; layout?: string };
const method: Record<string, [number, number, string]> = {
  studyDesign: [65, 480, '45-65 words (about 360 characters); name the confirmed design and its study-specific rationale'],
  studySetting: [180, 1600, '90-150 words; location, relevant context and study-specific suitability'],
  studyPopulation: [65, 480, '20-45 words; target and accessible population only'],
  sampleSize: [240, 2200, 'calculation/assumptions or an appropriate design-specific justification; do not invent numbers'],
  samplingMethod: [220, 2000, '65-120 words; reproducible participant-selection steps'],
  samplingProcedure: [220, 2000, '65-120 words; reproducible participant-selection steps'],
  inclusionExclusion: [150, 1400, 'concise eligibility rules, not an essay'],
  inclusionCriteria: [100, 900, 'clear inclusion rules only'], exclusionCriteria: [100, 900, 'justified additional exclusions only'],
  studyVariables: [160, 1500, 'define the actual study constructs and their measurements'],
  researchInstruments: [140, 1300, 'tools, relevant parts and objective alignment'],
  dataCollection: [220, 2000, 'consent and actual collection steps'],
  dataManagement: [220, 2000, 'checking, coding, storage and objective-aligned analysis'],
  dataAnalysis: [180, 1700, 'analysis methods for the actual objectives'],
  dataPresentation: [100, 900, '40-80 words; presentation formats only'],
  qualityControl: [200, 1800, 'design-appropriate quality safeguards and their use'],
  ethicalConsiderations: [200, 1800, 'permissions, consent, confidentiality and safeguards without claiming unverified approval'],
  limitations: [180, 1700, 'specific constraints, mitigation and residual limitations'],
  limitationsOfTheStudy: [180, 1700, 'specific constraints, mitigation and residual limitations'],
  dissemination: [100, 900, 'recipients and how findings will be shared'],
};
export function sectionDraftBudget(section: string, component: string): SectionDraftBudget | undefined {
  if (component === 'abstract') return { maxWords: 300, maxCharacters: 3200, target: 'at most 300 words; do not pad to a minimum', basis: 'guideline word limit', layout: 'At most one single-spaced page; verify after rendering.' };
  // UHPAB p. 40 sets a physical maximum. A word or character budget
  // would reject valid shorter layouts and miss long lines of text.
  if (section === 'chapter2' && component === 'introduction') return;
  if (component === 'introduction' && previews[section]) {
    const [maxWords,maxCharacters] = ({chapter1:[45,360],chapter3:[65,550],chapter4:[80,600],chapter5:[60,480]} as Record<string,number[]>)[section];
    return {maxWords,maxCharacters,target:previewPrompt(section),basis:'drafting guidance'};
  }
  if (section === 'chapter1' && component === 'background') return { maxWords: 550, maxCharacters: 4800, target: '4-6 evidence-based paragraphs, wider context to local gap', basis: 'drafting guidance', layout: 'UHPAB: at most two pages. Word/character budgets estimate layout, not a verified page count.' };
  if (section === 'chapter1' && component === 'statementOfProblem') return { maxWords: 200, maxCharacters: 1800, target: 'about 120-180 words covering ideal, actual situation, supported magnitude, consequences and local gap', basis: 'drafting guidance', layout: 'UHPAB: about half a page. Verify the rendered page; do not cut required evidence.' };
  if (section === 'chapter1') {
    const budgets: Record<string, [number, number, string]> = {
      generalObjective: [90, 800, '18-39 words; one sentence matching the approved topic; retain the actual population and setting'],
      justification: [160, 1600, 'one or two concise paragraphs explaining why this study is needed'],
      significance: [180, 1800, 'specific beneficiaries and how they may use the findings; no guaranteed outcomes'],
      scope: [110, 1100, 'three short paragraphs: Content scope, Geographical scope, Time scope'],
    };
    const budget = budgets[component];
    if (budget) return { maxWords: budget[0], maxCharacters: budget[1], target: budget[2], basis: 'drafting guidance' };
  }

  const budget = section === 'chapter3' ? method[component] : undefined;
  if (section==='chapter5') {
    const targets:Record<string,[number,number,string]>={
      conclusions:[200,1600,'one concise answer per objective in sequence, about half a page; do not add findings'],
      recommendations:[240,2000,'at least one feasible action per objective, including actor, method and timing'],
      implicationsToNursingPractice:[180,1400,'one or two short paragraphs linking findings to practice without claiming unmeasured effects'],
    };
    const target=targets[component];
    if(target) return {maxWords:target[0],maxCharacters:target[1],target:target[2],basis:'drafting guidance'};
  }
  return budget ? { maxWords: budget[0], maxCharacters: budget[1], target: budget[2], basis: 'drafting guidance' } : undefined;
}
