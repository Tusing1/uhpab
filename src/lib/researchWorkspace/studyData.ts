import { z } from 'zod';
import type { Project } from '@/types';
import { snapshotLegacyProject } from './legacySnapshot';
import { revisionRelationship } from './revisionArchive';
import type { StudyJourneyHost } from './studyJourney';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid collection date.').refine(value => { const date = new Date(`${value}T00:00:00Z`); return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value; }, 'Enter a valid collection date.');
const count = z.number().finite().int('Enter whole participant counts.').min(1, 'Enter at least one participant or completed response.').max(10_000_000, 'Participant counts exceed this local summary limit.');
const inputSchema = z.object({ sourceReference: z.string().trim().min(3, 'Name the data source or summary reference.').max(300), collectionStart: day, collectionEnd: day, approached: count, completed: count, findingsSummary: z.string().trim().min(30, 'Add a brief anonymized findings summary of at least 30 characters.').max(20_000), confirmed: z.literal(true) }).strict()
  .refine(value => value.collectionEnd >= value.collectionStart, 'Collection end must not precede the start.')
  .refine(value => value.completed <= value.approached, 'Completed responses cannot exceed participants approached.');
export type ActualStudyDataInput = z.infer<typeof inputSchema>;
const recordSchema = z.object({ schemaVersion: z.literal(1), ownerId: z.string().min(1), projectId: z.string().min(1), savedAt: z.string().datetime({ offset: true }), input: inputSchema, integrityHash: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
export type ActualStudyData = z.infer<typeof recordSchema>;
const digest = async (value: unknown) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value)))), byte => byte.toString(16).padStart(2, '0')).join('');
const context = (project: Project) => [project.id, project.userId, project.type, project.title, project.chapters._studyLink || null, project.chapters._studyContext || null,
  project.chapters.chapter1 && typeof project.chapters.chapter1 === 'object' ? (project.chapters.chapter1 as Record<string, unknown>).specificObjectives || null : null];

export function kampalaDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Kampala', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)!.value).join('-');
}

export async function inspectActualStudyData(project: Project) {
  if (project.type !== 'report' || project.chapters._actualStudyData === undefined) return { status: 'missing' as const, record: null };
  const parsed = recordSchema.safeParse(project.chapters._actualStudyData);
  if (!parsed.success || parsed.data.ownerId !== project.userId || parsed.data.projectId !== project.id) return { status: 'invalid' as const, record: null };
  const record = parsed.data;
  if (record.integrityHash !== await digest([context(project), record.input, record.savedAt])) return { status: 'changed' as const, record };
  return { status: 'recorded' as const, record };
}

export async function reportDraftEvidence(project: Project, section: string, component: string) {
  if (project.type !== 'report' || !(project.chapters._studyLink || project.chapters._objectiveFindings) || !(['chapter4', 'chapter5'].includes(section) || section === 'preliminaryPages' && component === 'abstract')) return null;
  const checked = await inspectActualStudyData(project);
  if (checked.status !== 'recorded') throw new Error('Record and confirm an anonymized study summary from the project overview before drafting report findings, discussion or abstract. No results have been generated.');
  if (section === 'chapter5' || component === 'abstract') {
    const values = project.chapters.chapter4;
    const findings = values && typeof values === 'object' && !Array.isArray(values) ? (values as Record<string, unknown>).objectiveFindings : '';
    if (typeof findings !== 'string' || !findings.replace(/<[^>]*>/g, '').trim()) throw new Error('Save the actual objective findings before drafting discussion or the report abstract.');
  }
  if (project.chapters._objectiveFindings) {
    const { findingsDraftEvidence } = await import('./objectiveFindings');
    return { ...checked.record.input, objectiveTables: await findingsDraftEvidence(project, section === 'chapter5' || component === 'abstract') };
  }
  return checked.record.input;
}

export async function saveActualStudyData(displayed: Project, input: unknown, host: StudyJourneyHost, writeProject: (project: Project) => Promise<Project>, now = new Date()) {
  if (displayed.id !== host.projectId || displayed.userId !== host.ownerId || displayed.type !== 'report') throw new Error('Enter data in this report\'s owner account.');
  const checked = inputSchema.safeParse(input);
  if (!checked.success) throw new Error(checked.error.issues[0]?.message || 'Check the study data fields before saving.');
  if (checked.data.collectionEnd > kampalaDate(now)) throw new Error('Completed data collection cannot end in the future.');
  const expected = await snapshotLegacyProject(displayed, host.ownerId);
  const current = async () => {
    const saved = await host.readSaved({ ownerId: host.ownerId, projectId: host.projectId });
    if (!saved || revisionRelationship(expected, await snapshotLegacyProject(saved, host.ownerId)) !== 'same') throw new Error('The saved report changed. Keep your summary and reload the current report before saving.');
    return saved;
  };
  await host.archive.capture({ ownerId: host.ownerId, projectId: host.projectId }, current, { expectedUpdatedAt: displayed.updatedAt });
  const saved = await current(), savedAt = now.toISOString();
  const record: ActualStudyData = { schemaVersion: 1, ownerId: host.ownerId, projectId: host.projectId, savedAt, input: checked.data, integrityHash: await digest([context(saved), checked.data, savedAt]) };
  const acknowledgement = await writeProject({ ...saved, chapters: { ...saved.chapters, _actualStudyData: record } });
  const verified = await inspectActualStudyData(acknowledgement);
  if (acknowledgement.id !== saved.id || acknowledgement.userId !== saved.userId || acknowledgement.updatedAt === saved.updatedAt || verified.status !== 'recorded' || verified.record.integrityHash !== record.integrityHash) throw new Error('The summary save could not be confirmed. Keep your text and reopen the saved report.');
  return acknowledgement;
}
