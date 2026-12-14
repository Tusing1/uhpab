import { legacySectionAliases } from '@/data/researchGuidelineRules';

const contentAliases: Record<string, string[]> = {
  statementOfProblem: ['problemStatement'],
  generalObjective: ['purpose'],
  specificObjectives: ['objectives'],
  body: ['content', 'literatureReview'],
  dataManagement: ['dataAnalysis'],
  qualityControl: ['qualityAssurance'],
  definitions: ['operationalDefinitions', 'definitionOfTerms'],
  acronyms: ['listOfAcronyms'],
  demographicCharacteristics: ['demographics'],
  objectiveFindings: ['results'],
  discussionOfFindings: ['discussion'],
  limitationsOfTheStudy: ['limitations'],
  implicationsToNursingPractice: ['implications'],
  ...legacySectionAliases,
};

export const getComponentContent = (chapters: any, section: string, component: string) => {
  const sectionData = chapters?.[section] || {};
  const directValue = sectionData[component];
  if (section === 'appendices' && component === 'ethicalRequirements' && !directValue) {
    return ['consentForm', 'approvalLetters', 'introductionLetter', 'schoolApprovals'].map(key => sectionData[key]).filter(value => typeof value === 'string' && value.trim()).join('\n');
  }
  if (section === 'preliminaryPages' && typeof directValue === 'string') {
    if (component === 'titlePage' && /supervisor|qualifications/i.test(directValue)) return '';
    if (component === 'tableOfContents' && /commitment|authorization|copyright/i.test(directValue)) return '';
  }
  if (typeof directValue === 'string' && directValue.trim()) return directValue;

  for (const alias of contentAliases[component] || []) {
    const aliasValue = sectionData[alias];
    if (typeof aliasValue === 'string' && aliasValue.trim()) return aliasValue;
  }

  return typeof directValue === 'string' ? directValue : '';
};
