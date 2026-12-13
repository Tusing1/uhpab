import { z } from 'zod';

export const ORIGINALITY_SCORING_VERSION = 'supplied-source-exclusions-2';
export const comparisonPolicySchema = z.object({ version: z.literal(ORIGINALITY_SCORING_VERSION), mode: z.literal('student-preview'),
  excludeQuotations: z.boolean(), excludeBibliography: z.boolean(), templates: z.array(z.object({ label: z.string().min(1).max(200), text: z.string().min(1).max(20_000) }).strict()).max(3) }).strict();
export type ComparisonScoringPolicy = z.infer<typeof comparisonPolicySchema>;
export const defaultComparisonPolicy = (): ComparisonScoringPolicy => ({ version: ORIGINALITY_SCORING_VERSION, mode: 'student-preview', excludeQuotations: false, excludeBibliography: false, templates: [] });
export type ExclusionReason = 'standard-research-phrase' | 'paired-quotation' | 'reference-list' | 'supplied-template';
export const exclusionReasonLabel = (reason: ExclusionReason) => ({ 'standard-research-phrase': 'Standard research phrase', 'paired-quotation': 'Paired quotation', 'reference-list': 'Reference list', 'supplied-template': 'Supplied template' })[reason];
export type ComparisonScoring = { version: typeof ORIGINALITY_SCORING_VERSION; policy: ComparisonScoringPolicy; breakdown: Array<{ reason: ExclusionReason; words: number }>; warnings: string[] };
export const comparisonScoringSchema = z.object({ version: z.literal(ORIGINALITY_SCORING_VERSION), policy: comparisonPolicySchema,
  breakdown: z.array(z.object({ reason: z.enum(['standard-research-phrase', 'paired-quotation', 'reference-list', 'supplied-template']), words: z.number().int().min(0).max(500_000) }).strict()).length(4),
  warnings: z.array(z.string().max(2000)).max(20) }).strict();
