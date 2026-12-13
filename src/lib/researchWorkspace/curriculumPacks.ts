import { getDocumentMarkingGuide, MARKING_RUBRIC_VERSION, markingGuideSourceUrl } from '@/data/markingGuide';
import { GUIDELINE_VERSION } from '@/data/researchGuidelineRules';
import { proposalStructure, reportStructure } from '@/data/uhpabGuidelines';
import { DEFENCE_RULES_VERSION } from '@/lib/defenceSectionRules';
import { curriculumPackSchema, reviewRunSchema } from './contracts';

// An adapter to the existing rules, not a new claim of official approval.
export const regionalDiplomaPack = curriculumPackSchema.parse({
  id: 'ug-health-diploma-practice', version: `${GUIDELINE_VERSION}:${MARKING_RUBRIC_VERSION}:defence-${DEFENCE_RULES_VERSION}`,
  region: 'UG', programme: 'Health diploma', authority: 'adapted-practice', effectiveDate: null,
  sourceVersions: { guidelines: GUIDELINE_VERSION, rubric: MARKING_RUBRIC_VERSION, defence: String(DEFENCE_RULES_VERSION) },
  provenance: [{ label: 'Current reconciled guideline implementation' }, { label: 'Published marking-guide reference; adapted totals', url: markingGuideSourceUrl }],
  documents: (['proposal', 'report'] as const).map(type => {
    const guide = getDocumentMarkingGuide(type);
    const structure = type === 'proposal' ? proposalStructure : reportStructure;
    return {
      type, expectedTotal: guide.reduce((total, section) => total + section.marks, 0),
      sections: Object.entries(structure).map(([id, section]) => ({ id, title: section.title, sectionIds: Object.keys(section.sections || {}) })),
      // Rubric area IDs differ from writing chapter IDs; keep the mapping explicit.
      criteria: guide.flatMap(section => section.criteria.map(criterion => ({ id: criterion.id, sectionId: ({ preliminary: 'preliminaryPages', introduction: 'chapter1', literature: 'chapter2', methodology: 'chapter3', results: 'chapter4', discussion: 'chapter5' } as Record<string, string>)[section.id] || section.id, marks: criterion.marks }))),
    };
  }),
});

/** Structural validation only; this does not establish that quoted evidence earns credit. */
export function parseReviewForPack(input: unknown, pack = regionalDiplomaPack) {
  const policy = curriculumPackSchema.parse(pack);
  const review = reviewRunSchema.parse(input);
  if (review.input.curriculumPackId !== policy.id || review.input.curriculumPackVersion !== policy.version) throw new Error('Review and curriculum versions differ.');
  const document = policy.documents.find(item => item.type === review.documentType);
  if (!document) throw new Error('Document type is not covered by this pack.');
  for (const finding of review.findings) {
    const criterion = document.criteria.find(item => item.id === finding.criterionId);
    if (!criterion || criterion.sectionId !== finding.sectionId || criterion.marks !== finding.total) throw new Error('Review criterion, section or marks differ from the pinned pack.');
  }
  return review;
}
