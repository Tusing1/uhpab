export const SECTION_BUDGET_VERSION = 'guideline-bounded-drafting-2';
export type SectionDraftBudget = { maxWords: number; maxCharacters: number; target: string; basis: 'drafting guidance' | 'guideline word limit'; layout?: string };
const method: Record<string, [number, number, string]> = {
  studyDesign: [100, 900, '50-85 words; name the confirmed design and its study-specific rationale'],
  studySetting: [180, 1600, '90-150 words; location, relevant context and study-specific suitability'],
  studyPopulation: [100, 900, '45-85 words; target and accessible population only'],
  sampleSize: [240, 2200, 'calculation/assumptions or an appropriate design-specific justification; do not invent numbers'],
  samplingMethod: [220, 2000, '100-180 words; reproducible participant-selection steps'],
  samplingProcedure: [220, 2000, '100-180 words; reproducible participant-selection steps'],
  inclusionExclusion: [150, 1400, 'concise eligibility rules, not an essay'],
  inclusionCriteria: [100, 900, 'clear inclusion rules only'], exclusionCriteria: [100, 900, 'justified additional exclusions only'],
  studyVariables: [160, 1500, 'define the actual study constructs and their measurements'],
  researchInstruments: [140, 1300, '60-110 words; tools, relevant parts and objective alignment'],
  dataCollection: [220, 2000, '100-180 words; consent and actual collection steps'],
  dataManagement: [220, 2000, 'checking, coding, storage and objective-aligned analysis'],
  dataAnalysis: [180, 1700, 'analysis methods for the actual objectives'],
  dataPresentation: [100, 900, '40-80 words; presentation formats only'],
  qualityControl: [200, 1800, 'design-appropriate quality safeguards and their use'],
  ethicalConsiderations: [200, 1800, 'permissions, consent, confidentiality and safeguards without claiming unverified approval'],
  limitations: [180, 1700, 'specific constraints, mitigation and residual limitations'],
  limitationsOfTheStudy: [180, 1700, 'specific constraints, mitigation and residual limitations'],
  dissemination: [100, 900, '40-80 words; recipients and how findings will be shared'],
};
export function sectionDraftBudget(section: string, component: string): SectionDraftBudget | undefined {
  if (component === 'abstract') return { maxWords: 300, maxCharacters: 3200, target: 'at most 300 words; do not pad to a minimum', basis: 'guideline word limit', layout: 'At most one single-spaced page; verify after rendering.' };
  if (component === 'introduction' && /^chapter[1345]$/.test(section)) return { maxWords: section === 'chapter1' ? 45 : 55, maxCharacters: 550, target: 'one short preview paragraph for THIS chapter only', basis: 'drafting guidance' };
  if (section === 'chapter1' && component === 'background') return { maxWords: 550, maxCharacters: 4800, target: '4-6 evidence-based paragraphs, wider context to local gap', basis: 'drafting guidance', layout: 'UHPAB: at most two pages. Word/character budgets estimate layout, not a verified page count.' };
  if (section === 'chapter1' && component === 'statementOfProblem') return { maxWords: 200, maxCharacters: 1800, target: 'about 120-180 words covering ideal, actual situation, supported magnitude, consequences and local gap', basis: 'drafting guidance', layout: 'UHPAB: about half a page. Verify the rendered page; do not cut required evidence.' };
  if (section === 'chapter1') {
    const budgets: Record<string, [number, number, string]> = {
      generalObjective: [90, 800, 'one sentence matching the approved topic; retain the actual population and setting'],
      justification: [160, 1600, 'one or two concise paragraphs explaining why this study is needed'],
      significance: [180, 1800, 'specific beneficiaries and how they may use the findings; no guaranteed outcomes'],
      scope: [110, 1100, 'content, geographical and time boundaries in one concise paragraph'],
    };
    const budget = budgets[component];
    if (budget) return { maxWords: budget[0], maxCharacters: budget[1], target: budget[2], basis: 'drafting guidance' };
  }
  if (section === 'chapter2' && component === 'introduction') return { maxWords: 140, maxCharacters: 1400, target: 'briefly introduce the dependent variable and objective-based review arrangement, not Chapter One', basis: 'drafting guidance', layout: 'About half a page; verify after rendering.' };
  const budget = section === 'chapter3' ? method[component] : undefined;
  return budget ? { maxWords: budget[0], maxCharacters: budget[1], target: budget[2], basis: 'drafting guidance' } : undefined;
}
