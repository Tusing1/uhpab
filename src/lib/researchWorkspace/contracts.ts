import { z } from 'zod';
import { jsonValueSchema } from '@/lib/projectPersistence';

const id = z.string().trim().min(1).max(200);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
export const curriculumPackSchema = z.object({
  id, version: id, region: id, programme: id,
  authority: z.enum(['adapted-practice', 'institution-approved']),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  sourceVersions: z.object({ guidelines: id, rubric: id, defence: id }).strict(),
  provenance: z.array(z.object({ label: id, url: z.string().url().optional() }).strict()).min(1),
  documents: z.array(z.object({
    type: z.enum(['proposal', 'report']), expectedTotal: z.number().finite().positive(),
    sections: z.array(z.object({ id, title: id, sectionIds: z.array(id) }).strict()),
    criteria: z.array(z.object({ id, sectionId: id, marks: z.number().finite().positive() }).strict()),
  }).strict()).min(1),
}).strict().superRefine((pack, context) => {
  const types = new Set();
  pack.documents.forEach((document, index) => {
    if (types.has(document.type)) context.addIssue({ code: 'custom', path: ['documents', index], message: 'Duplicate document type' });
    types.add(document.type);
    const sectionIds = document.sections.map(section => section.id);
    if (new Set(sectionIds).size !== sectionIds.length || new Set(document.criteria.map(criterion => criterion.id)).size !== document.criteria.length) context.addIssue({ code: 'custom', path: ['documents', index], message: 'Section and criterion identifiers must be unique' });
    if (document.criteria.some(criterion => !sectionIds.includes(criterion.sectionId))) context.addIssue({ code: 'custom', path: ['documents', index], message: 'Every criterion needs a known section' });
    if (Math.abs(document.criteria.reduce((sum, criterion) => sum + criterion.marks, 0) - document.expectedTotal) > 0.00001) context.addIssue({ code: 'custom', path: ['documents', index], message: 'Rubric marks do not tally' });
  });
});

export const revisionBindingSchema = z.object({
  ownerId: id, projectId: id, documentId: id, revisionId: id, contentHash: hash,
  curriculumPackId: id, curriculumPackVersion: id,
}).strict();
export type CurriculumPack = z.infer<typeof curriculumPackSchema>;
export type RevisionBinding = z.infer<typeof revisionBindingSchema>;

export const documentRecordSchema = z.object({
  id, ownerId: id, projectId: id, type: z.enum(['proposal', 'report']),
  curriculumPackId: id, curriculumPackVersion: id, currentRevisionId: id,
  representation: z.literal('legacy-project-json'),
}).strict();

export const legacyDocumentRevisionSchema = z.object({
  schemaVersion: z.literal(1), representation: z.literal('legacy-project-json'),
  createdAt: z.string().datetime({ offset: true }), binding: revisionBindingSchema,
  original: z.record(z.string(),jsonValueSchema.optional()),
}).strict().superRefine((revision, context) => {
  if (revision.original.id !== revision.binding.projectId || revision.original.user_id !== revision.binding.ownerId) {
    context.addIssue({ code: 'custom', path: ['binding'], message: 'Revision identity must match its preserved project' });
  }
  if (revision.createdAt !== revision.original.updated_at) context.addIssue({ code: 'custom', path: ['createdAt'], message: 'Revision timestamp must match its preserved project' });
});
export type LegacyDocumentRevision = z.infer<typeof legacyDocumentRevisionSchema>;

export const evidenceAnchorSchema = z.object({
  sourceId: id, attachmentId: id.optional(), blockId: id.optional(),
  pageNumber: z.number().int().positive().nullable(),
  quote: z.string().min(1).refine(text => text.trim().length > 0), provenance: z.enum(['manual', 'uploaded-text', 'provider-full-text', 'provider-abstract']),
}).strict();

export const reviewRunSchema = z.object({
  id, input: revisionBindingSchema, engineVersion: id,
  documentType: z.enum(['proposal', 'report']),
  kind: z.enum(['structure', 'ai-practice', 'supervisor']),
  findings: z.array(z.object({
    criterionId: id, sectionId: id, awarded: z.number().finite().nonnegative(), total: z.number().finite().positive(),
    status: z.enum(['awarded', 'partial', 'not-awarded', 'human-review']),
    evidence: z.array(evidenceAnchorSchema),
  }).strict()),
}).strict().superRefine((run, context) => {
  const seen = new Set();
  run.findings.forEach((finding, index) => {
    if (seen.has(finding.criterionId)) context.addIssue({ code: 'custom', path: ['findings', index], message: 'Duplicate criterion' });
    seen.add(finding.criterionId);
    if (finding.awarded > finding.total || (finding.awarded > 0 && !finding.evidence.length)) context.addIssue({ code: 'custom', path: ['findings', index], message: 'Credit needs bounded marks and evidence' });
    if (run.kind === 'structure' && finding.awarded > 0) context.addIssue({ code: 'custom', path: ['findings', index], message: 'A structure check cannot award academic marks' });
    if (finding.status === 'awarded' && finding.awarded !== finding.total) context.addIssue({ code: 'custom', path: ['findings', index], message: 'Awarded status requires full marks' });
    if (finding.status === 'partial' && (finding.awarded === 0 || finding.awarded === finding.total)) context.addIssue({ code: 'custom', path: ['findings', index], message: 'Partial status requires some but not all marks' });
    if ((finding.status === 'not-awarded' || finding.status === 'human-review') && finding.awarded !== 0) context.addIssue({ code: 'custom', path: ['findings', index], message: 'Unconfirmed findings cannot receive credit' });
  });
});
export type ReviewRun = z.infer<typeof reviewRunSchema>;

export const exportJobSchema = z.object({
  id, input: revisionBindingSchema,
  format: z.enum(['docx', 'pdf', 'pptx']), templateVersion: id,
  status: z.enum(['queued', 'running', 'ready', 'failed', 'cancelled']),
  artifactId: id.optional(), warnings: z.array(z.string()),
}).strict().superRefine((job, context) => {
  if (job.status === 'ready' && !job.artifactId) context.addIssue({ code: 'custom', path: ['artifactId'], message: 'A ready export requires an artifact reference' });
  if (job.status !== 'ready' && job.artifactId) context.addIssue({ code: 'custom', path: ['artifactId'], message: 'Only a completed export can expose an artifact' });
});

export function sameRevision(left: RevisionBinding, right: RevisionBinding) {
  const a = revisionBindingSchema.parse(left), b = revisionBindingSchema.parse(right);
  return (Object.keys(a) as Array<keyof RevisionBinding>).every(key => a[key] === b[key]);
}
