import { z } from 'zod';
import type { Project } from '@/types';
import { projectFromDatabase, projectToDatabase, defaultProjectProgress } from '@/lib/projectPersistence';
import { proposalStructure, reportStructure } from '@/data/uhpabGuidelines';
import { stripHtmlWithBreaks } from '@/lib/uhpabWritingEngine';
import { snapshotLegacyProject, snapshotPayloadMatchesProject } from './legacySnapshot';
import { revisionRelationship, type ArchivedProjectRevision, type createProjectRevisionArchive, type SavedProjectReader } from './revisionArchive';

const id = z.string().min(1).max(200);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const linkSchema = z.object({ schemaVersion: z.literal(1), ownerId: id, proposalId: id, inputId: hash, policy: z.literal('proposal-report-draft-1') }).strict();
const planPayloadSchema = linkSchema.extend({ reportId: z.string().uuid(), preparedAt: z.string().datetime({ offset: true }), proposalUpdatedAt: z.string().datetime({ offset: true }) }).strict();
const planSchema = planPayloadSchema.extend({ confirmationHash: hash }).strict();
export type ReportTransitionPlan = z.infer<typeof planSchema>;
export type StudyJourneyHost = { ownerId: string; projectId: string; archive: ReturnType<typeof createProjectRevisionArchive>; readSaved: SavedProjectReader };
const digest = async (value: unknown) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value)))), byte => byte.toString(16).padStart(2, '0')).join('');

export function reportProposalLink(project: Project) {
  const value = project.chapters._studyLink;
  if (value === undefined) return null;
  const parsed = linkSchema.safeParse(value);
  if (!parsed.success || project.type !== 'report' || parsed.data.ownerId !== project.userId || parsed.data.proposalId === project.id) throw new Error('The saved study connection is invalid. No new report was created.');
  return parsed.data;
}

export function findLinkedReport(projects: Project[], ownerId: string, proposalId: string) {
  const matches = projects.filter(project => project.userId === ownerId && project.type === 'report').filter(project => reportProposalLink(project)?.proposalId === proposalId);
  if (matches.length > 1) throw new Error('This proposal has more than one linked report. Keep the existing documents; resolve the connection before creating another.');
  return matches[0] || null;
}

export function savedChapterSections(project: Project, chapter: string) {
  const structure = project.type === 'report' ? reportStructure : proposalStructure;
  const values = project.chapters[chapter];
  if (!values || typeof values !== 'object' || Array.isArray(values)) return 0;
  return Object.keys(structure[chapter]?.sections || {}).filter(key => key !== 'researchObjectives' && Object.prototype.hasOwnProperty.call(values, key) && typeof (values as Record<string, unknown>)[key] === 'string' && stripHtmlWithBreaks((values as Record<string, string>)[key]).trim()).length;
}

export async function prepareReportTransition(displayed: Project, host: StudyJourneyHost): Promise<ReportTransitionPlan> {
  if (displayed.id !== host.projectId || displayed.userId !== host.ownerId || displayed.type !== 'proposal') throw new Error('Open the saved proposal in its owner account before starting a report.');
  const expected = await snapshotLegacyProject(displayed, host.ownerId);
  const readCurrent: SavedProjectReader = async scope => {
    const latest = await host.readSaved(scope);
    if (!latest || latest.type !== 'proposal' || revisionRelationship(expected, await snapshotLegacyProject(latest, host.ownerId)) !== 'same') throw new Error('The proposal changed. Reload the saved project before starting its report.');
    return latest;
  };
  const copy = await host.archive.capture({ ownerId: host.ownerId, projectId: host.projectId }, readCurrent, { expectedUpdatedAt: displayed.updatedAt });
  const payload = planPayloadSchema.parse({ schemaVersion: 1, ownerId: host.ownerId, proposalId: displayed.id, inputId: copy.inputId, policy: 'proposal-report-draft-1', reportId: crypto.randomUUID(), preparedAt: new Date().toISOString(), proposalUpdatedAt: displayed.updatedAt });
  return Object.freeze({ ...payload, confirmationHash: await digest(payload) });
}

function reportDraft(copy: ArchivedProjectRevision, plan: ReportTransitionPlan): Project {
  const source = projectFromDatabase(copy.snapshot.original as unknown as Parameters<typeof projectFromDatabase>[0]);
  const chapters: Project['chapters'] = { preliminaryPages: {}, chapter4: {}, chapter5: {}, _sectionReviews: {}, _tableFigureRegister: [] };
  for (const key of ['chapter1', 'chapter2', 'chapter3', 'references', '_sourcesLibrary']) if (source.chapters[key] !== undefined) chapters[key] = structuredClone(source.chapters[key]);
  const context = source.chapters._studyContext;
  chapters._studyContext = Object.fromEntries(['setting', 'population', 'objectives', 'design', 'sampling', 'objectiveCount'].flatMap(key => context && typeof context === 'object' && !Array.isArray(context) && typeof (context as Record<string, unknown>)[key] === 'string' ? [[key, (context as Record<string, string>)[key]]] : []));
  chapters._objectiveCount = source.chapters._objectiveCount === 2 ? 2 : 3;
  const sharedAppendices = Object.keys(reportStructure.appendices.sections || {}).filter(key => Object.prototype.hasOwnProperty.call(proposalStructure.appendices.sections || {}, key));
  const appendix = source.chapters.appendices;
  chapters.appendices = Object.fromEntries(sharedAppendices.flatMap(key => appendix && typeof appendix === 'object' && !Array.isArray(appendix) && Object.prototype.hasOwnProperty.call(appendix, key) ? [[key, structuredClone((appendix as Record<string, unknown>)[key])]] : []));
  chapters._studyLink = linkSchema.parse({ schemaVersion: plan.schemaVersion, ownerId: plan.ownerId, proposalId: plan.proposalId, inputId: plan.inputId, policy: plan.policy });
  const report: Project = { id: plan.reportId, userId: source.userId, title: source.title, type: 'report', createdAt: plan.preparedAt, updatedAt: plan.preparedAt, progress: defaultProjectProgress('report'), chapters, ...(source.schoolId ? { schoolId: source.schoolId } : {}) };
  projectToDatabase(report);
  return report;
}

export async function confirmReportTransition(input: ReportTransitionPlan, confirmedHash: string, host: StudyJourneyHost, commit: (change: (projects: Project[]) => Project[]) => Promise<Project[]>) {
  const plan = planSchema.parse(input), { confirmationHash, ...payload } = plan;
  if (plan.ownerId !== host.ownerId || plan.proposalId !== host.projectId || confirmedHash !== confirmationHash || await digest(payload) !== confirmationHash) throw new Error('The report connection changed after preview. Open and confirm it again.');
  const copy = await host.archive.get({ ownerId: host.ownerId, projectId: host.projectId }, plan.inputId);
  if (!copy || copy.snapshot.original.type !== 'proposal' || copy.snapshot.createdAt !== plan.proposalUpdatedAt) throw new Error('The preserved proposal input is unavailable. No report was created.');
  const latest = await host.readSaved({ ownerId: host.ownerId, projectId: host.projectId });
  if (!latest || revisionRelationship(copy.snapshot, await snapshotLegacyProject(latest, host.ownerId)) !== 'same') throw new Error('The proposal or guide changed after preview. Reload it before starting a report.');
  const report = reportDraft(copy, plan);
  let selectedId = '';
  const committed = await commit(projects => {
    const source = projects.find(project => project.id === plan.proposalId && project.userId === host.ownerId);
    if (!source || !snapshotPayloadMatchesProject(copy.snapshot, source)) throw new Error('The proposal changed elsewhere. No report was created.');
    const existing = findLinkedReport(projects, host.ownerId, plan.proposalId);
    if (existing) { selectedId = existing.id; return projects; }
    if (projects.some(project => project.id === report.id)) throw new Error('The report identity is already in use. Existing work has not been replaced.');
    selectedId = report.id;
    return [report, ...projects];
  });
  const saved = committed.find(project => project.id === selectedId && project.userId === host.ownerId && project.type === 'report');
  if (!saved || reportProposalLink(saved)?.proposalId !== plan.proposalId) throw new Error('The report save could not be confirmed. Reload the proposal to look for its linked report before retrying.');
  return saved;
}
