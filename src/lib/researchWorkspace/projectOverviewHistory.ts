import type { Project } from '@/types';
import { readStoredProjects } from '@/lib/projectSave';
import { projectFromDatabase } from '@/lib/projectPersistence';
import { projectReviewText } from '@/lib/projectReviewText';
import { proposalStructure, reportStructure } from '@/data/uhpabGuidelines';
import { stripHtmlWithBreaks } from '@/lib/uhpabWritingEngine';
import { regionalDiplomaPack } from './curriculumPacks';
import { snapshotLegacyProject } from './legacySnapshot';
import { revisionRelationship, type createProjectRevisionArchive, type SavedProjectReader } from './revisionArchive';
import { resolveSavedSection, savedSectionReferenceSchema, sectionFromArchivedInput } from './sectionHandoff';
import { reviewSavedSection, type createSectionReviewStore } from './sectionReview';

export function hasUnboundProjectScore(project: Pick<Project, 'plagiarismScore'>) {
  return typeof project.plagiarismScore === 'number' && Number.isFinite(project.plagiarismScore);
}

export function localOverviewHistoryReader(ownerId: string, projectId: string, storage: Pick<Storage, 'getItem'>): SavedProjectReader {
  return async scope => {
    if (!ownerId?.trim() || !projectId?.trim() || scope.ownerId !== ownerId || scope.projectId !== projectId) throw new Error('Open this history in its project owner account.');
    return readStoredProjects(storage, ownerId).find(project => project.id === projectId) || null;
  };
}

export type OverviewHost = { ownerId: string; projectId: string; archive: ReturnType<typeof createProjectRevisionArchive>; reviews: ReturnType<typeof createSectionReviewStore>; readSaved: SavedProjectReader };
export type OverviewSectionChoice = { value: string; label: string; groupLabel: string; sectionId: string; componentId: string };

function reviewableSections(copy: NonNullable<Awaited<ReturnType<OverviewHost['archive']['get']>>>, project: Project): OverviewSectionChoice[] {
  if (copy.snapshot.binding.curriculumPackId !== regionalDiplomaPack.id || copy.snapshot.binding.curriculumPackVersion !== regionalDiplomaPack.version) return [];
  const structure = project.type === 'report' ? reportStructure : proposalStructure;
  return regionalDiplomaPack.documents.find(document => document.type === project.type)!.sections.flatMap(section =>
    (section.sectionIds.length ? section.sectionIds : ['content']).flatMap(componentId => {
      const values = Object.prototype.hasOwnProperty.call(project.chapters, section.id) ? project.chapters[section.id] : null;
      const html = values && typeof values === 'object' && !Array.isArray(values) && Object.prototype.hasOwnProperty.call(values, componentId) ? (values as Record<string, unknown>)[componentId] : null;
      if (typeof html !== 'string' || !stripHtmlWithBreaks(html).trim()) return [];
      sectionFromArchivedInput({ projectId: copy.projectId, inputId: copy.inputId, sectionId: section.id, componentId, purpose: 'review' }, copy);
      return [{ value: `${section.id}.${componentId}`, sectionId: section.id, componentId, groupLabel: section.title,
        label: structure[section.id]?.sections?.[componentId]?.title || structure[section.id]?.title || componentId }];
    }));
}

export async function openOverviewHistoryInput(inputId: string, host: OverviewHost) {
  const scope = { ownerId: host.ownerId, projectId: host.projectId };
  const copy = await host.archive.get(scope, inputId);
  if (!copy) throw new Error('This saved version is unavailable. Close this view and reload project history.');
  const latest = await host.readSaved(scope);
  if (!latest || latest.id !== scope.projectId || latest.userId !== scope.ownerId) throw new Error('The project is no longer available in this account.');
  const relationship = revisionRelationship(copy.snapshot, await snapshotLegacyProject(latest, scope.ownerId));
  if (relationship === 'unrelated') throw new Error('This input belongs to a different document.');
  const project = projectFromDatabase(copy.snapshot.original as unknown as Parameters<typeof projectFromDatabase>[0]);
  return { inputId, title: 'Saved project version', text: projectReviewText(project), sections: reviewableSections(copy, project),
    savedAt: copy.snapshot.createdAt, status: relationship === 'same' ? 'current' as const : relationship === 'different-rules' ? 'guide-changed' as const : 'earlier-draft' as const };
}

export async function captureOverviewReviewVersion(displayed: Project, host: OverviewHost) {
  if (displayed.id !== host.projectId || displayed.userId !== host.ownerId) throw new Error('Open the project in its owner account before saving a review version.');
  const expected = await snapshotLegacyProject(displayed, host.ownerId);
  const readAcknowledged: SavedProjectReader = async scope => {
    const latest = await host.readSaved(scope);
    if (!latest || latest.id !== host.projectId || latest.userId !== host.ownerId) throw new Error('The saved project is no longer available in this account.');
    if (revisionRelationship(expected, await snapshotLegacyProject(latest, host.ownerId)) !== 'same') throw new Error('The saved draft changed. Reload the project page before saving a review version.');
    return latest;
  };
  const copy = await host.archive.capture({ ownerId: host.ownerId, projectId: host.projectId }, readAcknowledged, { expectedUpdatedAt: displayed.updatedAt });
  return openOverviewHistoryInput(copy.inputId, host);
}

export async function reviewOverviewSection(input: unknown, host: OverviewHost) {
  const reference = savedSectionReferenceSchema.parse(input);
  if (reference.projectId !== host.projectId || reference.purpose !== 'review') throw new Error('Choose a review section from this saved project version.');
  const resolveCurrent = async () => {
    const source = await resolveSavedSection(reference, host.ownerId, host.archive, host.readSaved);
    if (source.status !== 'current') throw new Error('The saved draft changed. Save its current review version before starting a new review.');
    return source;
  };
  const source = await resolveCurrent();
  let review = await host.reviews.get(source);
  if (!review) {
    const prepared = reviewSavedSection(source);
    const latest = await resolveCurrent();
    review = await host.reviews.save(latest, prepared);
  }
  const latest = await resolveSavedSection(reference, host.ownerId, host.archive, host.readSaved);
  return { inputId: reference.inputId, title: 'Saved wording review', text: source.text, savedAt: review.createdAt,
    status: latest.status === 'current' ? 'current' as const : 'earlier-draft' as const, review };
}

export async function openOverviewHistoryReview(input: unknown, host: OverviewHost) {
  const reference = savedSectionReferenceSchema.parse(input);
  if (reference.projectId !== host.projectId) throw new Error('This review belongs to a different project.');
  const source = await resolveSavedSection(reference, host.ownerId, host.archive, host.readSaved);
  const review = await host.reviews.get(source);
  if (!review) throw new Error('This review is no longer available. Close this view and reload project history.');
  const latest = await resolveSavedSection(reference, host.ownerId, host.archive, host.readSaved);
  return { inputId: reference.inputId, title: 'Saved wording review', text: source.text, savedAt: review.createdAt,
    status: latest.status === 'current' ? 'current' as const : 'earlier-draft' as const, review };
}
