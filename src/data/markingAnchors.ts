import { getDocumentMarkingGuide, MARKING_RUBRIC_VERSION } from './markingGuide';

export const MARKING_ANCHORS_VERSION = 'uhpab-calibration-anchors-v1';
export const ANCHORED_SCORER_VERSION = 'weighted-evidence-credit-v2';
export const anchoredMarkingRelease = { publicRollout: false, humanApproval: 'pending-calibration' } as const;

export type MarkingAnchor = {
  id: string;
  label: string;
  marks: number;
  full: string;
  partial: string;
  none: string;
};
export type AnchoredCriterion = {
  id: string;
  sectionId: string;
  label: string;
  marks: number;
  anchors: MarkingAnchor[];
};

const definitions: Record<string, MarkingAnchor[]> = {
  'problem-statement': [
    { id: 'ideal', label: 'Ideal situation', marks: 0.5,
      full: 'A study-specific, defensible expected situation is explained, not merely labelled ideal.',
      partial: 'A relevant expectation is identifiable but briefly asserted or insufficiently developed.',
      none: 'No relevant expected situation is explained, or only a heading/placeholder is supplied.' },
    { id: 'actual', label: 'Current local situation', marks: 0.5,
      full: 'The current problem is clearly explained for the named population and setting.',
      partial: 'A local problem is mentioned but its actual situation is unclear or underdeveloped.',
      none: 'No actual local problem is described, or a different population/setting is substituted.' },
    { id: 'magnitude', label: 'Supported magnitude', marks: 1,
      full: 'Relevant, traceable evidence establishes the size or extent of the problem, with correct population, setting and denominator; no invented local statistics.',
      partial: 'Some relevant evidence establishes limited extent, but attribution, denominator or applicability needs qualification.',
      none: 'No magnitude evidence is supplied, or the only support is a placeholder, invented statistic or unsupported national extrapolation.' },
    { id: 'consequences', label: 'Consequences if not addressed', marks: 1,
      full: 'Developed, plausible consequences of leaving this specific problem unaddressed are explained without unsupported causal or benefit claims.',
      partial: 'A plausible consequence is identified but the explanation of how it follows or why it matters is brief or incomplete.',
      none: 'No consequence is explained, or the statement only promises unmeasured benefits or unsupported outcomes.' },
    { id: 'local-gap', label: 'Specific unresolved local gap', marks: 1,
      full: 'The unresolved knowledge gap is developed and linked to a necessary, answerable study in the named group and setting.',
      partial: 'A relevant unresolved issue is named, but its local specificity or link to the proposed inquiry is underdeveloped.',
      none: 'No specific gap is explained; a generic claim that research is needed is not a gap.' },
  ],
  objectives: [
    { id: 'distinct', label: 'Two or three distinct objectives', marks: 0.5,
      full: 'Two or three specific objectives address genuinely different constructs or measurements without duplication.',
      partial: 'There are relevant specific objectives, but their number, separation or distinctness needs correction.',
      none: 'No identifiable specific objectives, or only repeated generic aspirations, are supplied.' },
    { id: 'measurable-action', label: 'Observable action and measure', marks: 0.5,
      full: 'Each objective states an observable, measurable research action such as determine, assess, estimate, establish or describe, with a defined construct.',
      partial: 'Some actions are measurable, but one or more objectives remain vague or the required measurement is unclear.',
      none: 'Only construct names or aspirations such as improve everything are supplied; no measurable research action is stated.' },
    { id: 'topic-alignment', label: 'Specific topic alignment', marks: 1,
      full: 'All objectives retain the general objective, actual issue, variables, population, age boundaries and local setting without national or outcome expansion.',
      partial: 'Some objectives align, but a specific population, construct, boundary or setting mismatch remains.',
      none: 'Objectives do not answer the actual local topic or substitute unrelated programme/national-health aims.' },
    { id: 'answerable', label: 'Achievable with the methods', marks: 0.5,
      full: 'The planned or actual design, data and instruments can answer each objective; descriptive designs do not claim to prove causation.',
      partial: 'The methods can answer some objectives, but an identifiable measurement or design mismatch remains.',
      none: 'No objective is answerable by the supplied methods, or the only action claims an effect the design cannot establish.' },
    { id: 'time-bound', label: 'Defined study time boundary', marks: 0.5,
      full: 'A consistent study period or observation window applies to the objectives, explicitly or through a clear shared scope statement.',
      partial: 'A period is identifiable but its application or consistency with the objectives is unclear.',
      none: 'No applicable study period is supplied, or contradictory dates prevent a coherent time boundary.' },
  ],
  'tables-figures': [
    { id: 'objective-coverage', label: 'Coverage of every objective', marks: 2,
      full: 'Readable findings answer every actual specific objective and are logically organised.',
      partial: 'Findings answer at least one objective, but another objective is missing or incompletely addressed.',
      none: 'No supplied finding answers an actual specific objective.' },
    { id: 'reported-counts', label: 'Supported counts and categories', marks: 2,
      full: 'Reported counts and categories are internally consistent and traceable within the supplied results; this does not authenticate raw data.',
      partial: 'Some usable counts are present, but category completeness or internal consistency is defective.',
      none: 'No usable reported counts are supplied, or the available counts are wholly unsupported/contradictory.' },
    { id: 'denominators-totals', label: 'Denominators, percentages and totals', marks: 2,
      full: 'Denominators are explicit and appropriate; supplied percentages and totals reconcile arithmetically, including stated missing or multiple-response data.',
      partial: 'Some denominators or calculations are usable, but a specific percentage, total or reconciliation error remains.',
      none: 'No usable denominator or reconciliation is available; totals/percentages cannot support the reported distribution.' },
    { id: 'captions-order', label: 'Captions and numbering', marks: 1,
      full: 'Observable titles, captions and numbering identify the actual displayed results consistently and in a logical order.',
      partial: 'Results can be identified, but an observable caption, numbering or ordering defect remains.',
      none: 'No meaningful observable captions/identifiers are supplied; do not infer formatting from a mere heading.' },
    { id: 'data-consistency', label: 'Consistency of descriptions', marks: 1,
      full: 'Supplied result descriptions faithfully represent the actual displayed data, without invented or contradictory values.',
      partial: 'Some descriptions match the displayed data, but an identifiable contradiction or unsupported claim remains.',
      none: 'There is no result description to assess, or none accurately represents the displayed data.' },
  ],
  'results-interpretation': [
    { id: 'count-accuracy', label: 'Accurate reported counts', marks: 1,
      full: 'The reported respondent counts/categories are correct and consistent within the supplied findings.',
      partial: 'Some counts are accurate, but a specific discrepancy or incomplete category remains.',
      none: 'No usable counts are supplied, or the counts do not match the actual presented findings.' },
    { id: 'percentage-accuracy', label: 'Accurate denominators and percentages', marks: 1,
      full: 'Denominators and percentages accurately describe the relevant respondent distributions and reconcile with reported counts.',
      partial: 'Some calculations are correct, but a denominator, percentage or total needs correction.',
      none: 'No usable denominator/percentage is supplied, or the numerical interpretation is unsupported.' },
    { id: 'explanatory-narrative', label: 'Explanatory narrative', marks: 1,
      full: 'Actual prose explains the main distributions or patterns objective by objective, rather than only repeating table cells.',
      partial: 'A real explanatory narrative exists but is incomplete, mainly repeats figures or misses an objective.',
      none: 'Only tables, headings or copied counts are supplied; no explanatory prose is present.' },
    { id: 'bounded-meaning', label: 'Supported meaning and limitations', marks: 1,
      full: 'Actual explanatory prose states what the patterns mean within the study and respects the design, sample and uncertainty.',
      partial: 'Some meaning is explained, but an identifiable overclaim, omission or design/scope limitation remains.',
      none: 'No meaning is explained, or the only explanation claims unsupported causation, national representation or unmeasured benefits. Absence of a causal claim alone earns no credit.' },
  ],
};

export const anchoredMarkingPolicy = [
  'These are proposed practice scoring anchors, not an official examiner guide or an approved calibrated engine.',
  'Full earns the allocated anchor points; partial earns exactly half; not awarded earns zero. Add integer hundredths without rounding individual thirds or imposing whole-mark rounding.',
  'A heading, keyword, claimed compliance or placeholder is not substantive evidence. Judge development and correctness, not word count alone. There is no automatic half-page penalty.',
  'Accept equivalent measurable action wording. Construct-first headings and action-first objectives are both acceptable; no mandatory To determine phrase or repeated date in every objective.',
  'Deduct within the affected anchor only. Do not erase genuine count evidence because a different percentage, caption or objective is defective; identify the defect and concrete correction.',
  'Unassessable means the evidence cannot be inspected, not that it is absent. Defer the anchor and criterion with a null award; show known subtotal and pending allocation separately, never a final total.',
  'Evidence is section-bound. Alignment context is not quotable evidence. A present citation does not verify source authenticity, and readable numerical consistency does not authenticate raw data.',
];

export function getAnchoredCriteria(documentType: 'proposal' | 'report'): AnchoredCriterion[] {
  return getDocumentMarkingGuide(documentType).flatMap(section => section.criteria
    .filter(criterion => Object.prototype.hasOwnProperty.call(definitions, criterion.id))
    .map(criterion => ({ id: criterion.id, sectionId: section.id, label: criterion.label, marks: criterion.marks,
      anchors: definitions[criterion.id].map(anchor => ({ ...anchor })) })));
}

export const anchoredMarkingVersions = {
  baseRubricVersion: MARKING_RUBRIC_VERSION,
  anchorsVersion: MARKING_ANCHORS_VERSION,
  scorerVersion: ANCHORED_SCORER_VERSION,
} as const;
