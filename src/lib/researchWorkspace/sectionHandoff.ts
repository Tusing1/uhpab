import { z } from 'zod';
import { projectFromDatabase } from '@/lib/projectPersistence';
import { stripHtmlWithBreaks } from '@/lib/uhpabWritingEngine';
import { curriculumPackSchema, type CurriculumPack } from './contracts';
import { regionalDiplomaPack } from './curriculumPacks';
import { snapshotLegacyProject } from './legacySnapshot';
import { revisionRelationship, type ArchivedProjectRevision, type RevisionScope, type SavedProjectReader } from './revisionArchive';

const key = z.string().regex(/^[a-zA-Z][a-zA-Z0-9-]*$/).max(100).refine(value => !['constructor', 'prototype'].includes(value));
export const savedSectionReferenceSchema = z.object({
  projectId: z.string().min(1).max(200).refine(value => value === value.trim()),
  inputId: z.string().regex(/^[a-f0-9]{64}$/),
  sectionId: key, componentId: key, purpose: z.enum(['review', 'improve']),
}).strict();
export type SavedSectionReference = z.infer<typeof savedSectionReferenceSchema>;
type ArchiveReader = { get(scope: RevisionScope, inputId: string): Promise<ArchivedProjectRevision | null> };
const parseReference = (input: unknown) => {
  const parsed = savedSectionReferenceSchema.safeParse(input);
  if (!parsed.success) throw new Error('This section link is incomplete or invalid. Open it again from the saved project input.');
  return parsed.data;
};

export function savedSectionTrialHref(input: unknown) {
  const reference = parseReference(input);
  return `/project-section-trial?${new URLSearchParams(reference)}`;
}

export function savedSectionReferenceFromSearch(search: string) {
  const entries = [...new URLSearchParams(search)];
  if (new Set(entries.map(([key]) => key)).size !== entries.length) throw new Error('The section link contains repeated fields. Reopen it from the saved input.');
  return parseReference(Object.fromEntries(entries));
}

/** The caller must obtain this immutable copy from an integrity-checking, owner-scoped archive. */
export function sectionFromArchivedInput(input: unknown, copy: ArchivedProjectRevision, pack: CurriculumPack = regionalDiplomaPack) {
  const reference = parseReference(input);
  if (copy.inputId !== reference.inputId || copy.projectId !== reference.projectId) throw new Error('The section and saved input differ. Reopen it from the project.');
  const policy = curriculumPackSchema.parse(pack), binding = copy.snapshot.binding;
  if (binding.curriculumPackId !== policy.id || binding.curriculumPackVersion !== policy.version) throw new Error('The marking guide has changed. Pin a saved input with the current guide before continuing.');
  const project = projectFromDatabase(copy.snapshot.original as unknown as Parameters<typeof projectFromDatabase>[0]);
  const document = policy.documents.find(item => item.type === project.type);
  const section = document?.sections.find(item => item.id === reference.sectionId);
  const allowedComponents = section?.sectionIds.length ? section.sectionIds : ['content'];
  if (!section || !allowedComponents.includes(reference.componentId)) throw new Error('This section is not part of the saved document guide. Choose it again from the project.');
  const chapters = project.chapters;
  const values = Object.prototype.hasOwnProperty.call(chapters, reference.sectionId) ? chapters[reference.sectionId] : null;
  const html = values && typeof values === 'object' && !Array.isArray(values) && Object.prototype.hasOwnProperty.call(values, reference.componentId)
    ? (values as Record<string, unknown>)[reference.componentId] : undefined;
  const text = typeof html === 'string' ? stripHtmlWithBreaks(html) : '';
  if (typeof html !== 'string' || !text.trim()) throw new Error('No saved text was found in this section. Write and save it before opening a review or correction.');
  return Object.freeze({ reference: Object.freeze(reference), binding, projectTitle: project.title,
    sectionTitle: section.title, originalHtml: html, text, savedUpdatedAt: copy.snapshot.createdAt });
}

/** The host supplies the signed-in owner and an integrity-checking archive, never a URL owner. */
export async function resolveSavedSection(input: unknown, ownerId: string | undefined, archive: ArchiveReader, readSaved: SavedProjectReader, pack: CurriculumPack = regionalDiplomaPack) {
  const reference = parseReference(input);
  if (!ownerId?.trim()) throw new Error('Sign in to the project owner account before opening this section.');
  const scope = { ownerId, projectId: reference.projectId };
  const copy = await archive.get(scope, reference.inputId);
  if (!copy || copy.inputId !== reference.inputId || copy.ownerId !== ownerId || copy.projectId !== reference.projectId) throw new Error('This saved input is not available in this account. Reopen it from the project.');
  const policy = curriculumPackSchema.parse(pack);
  const section = sectionFromArchivedInput(reference, copy, policy);
  const latest = await readSaved({ ...scope });
  if (!latest || latest.userId !== ownerId || latest.id !== reference.projectId) throw new Error('The current project is no longer available in this account. No section was opened.');
  const relationship = revisionRelationship(copy.snapshot, await snapshotLegacyProject(latest, ownerId, policy));
  if (relationship === 'unrelated') throw new Error('The saved input and current document differ. Reopen the correct project.');
  return Object.freeze({ ...section, status: relationship === 'same' ? 'current' as const : 'saved-project-changed' as const });
}
export type ResolvedSavedSection = Awaited<ReturnType<typeof resolveSavedSection>>;
