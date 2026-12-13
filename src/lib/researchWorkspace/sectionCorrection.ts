import type { Project } from '@/types';
import { projectToDatabase } from '@/lib/projectPersistence';
import { sameRevision } from './contracts';
import { resolveSavedSection } from './sectionHandoff';
import { SECTION_REVIEW_LIMITS } from './sectionReview';

type ResolverArguments = Parameters<typeof resolveSavedSection>;
type CorrectionHost = { ownerId: ResolverArguments[1]; archive: ResolverArguments[2]; readSaved: ResolverArguments[3]; pack?: ResolverArguments[4] };
type ProjectWriter = (project: Project) => Promise<Project>;
const paragraphs = (text: string) => text.split(/\n\s*\n/).map(paragraph => `<p>${paragraph.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/\n/g, '<br>')}</p>`).join('');
const digest = async (value: unknown) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value)))), byte => byte.toString(16).padStart(2, '0')).join('');

export async function prepareSectionCorrection(reference: unknown, replacement: string, host: CorrectionHost) {
  if (typeof replacement !== 'string' || !replacement.trim()) throw new Error('Enter the correction text before previewing it.');
  if (replacement.length > SECTION_REVIEW_LIMITS.characters) throw new Error('This correction exceeds the private section budget. Nothing was shortened or saved.');
  const section = await resolveSavedSection(reference, host.ownerId, host.archive, host.readSaved, host.pack);
  if (section.reference.purpose !== 'improve') throw new Error('Open the correction action before changing a section.');
  if (section.status !== 'current') throw new Error('This saved input is older than the current project. Keep your correction and reopen the current draft.');
  const afterText = replacement.replace(/\r\n?/g, '\n').trim();
  if (afterText === section.text) throw new Error('There are no wording changes to save.');
  const payload = { reference: section.reference, binding: section.binding, beforeHtml: section.originalHtml, beforeText: section.text,
    afterText, afterHtml: paragraphs(afterText), expectedUpdatedAt: section.savedUpdatedAt };
  return Object.freeze({ ...payload, proposalHash: await digest(payload) });
}
export type PreparedSectionCorrection = Awaited<ReturnType<typeof prepareSectionCorrection>>;

/** The host writer must enforce compare-and-save using the opened updatedAt value. */
export async function applySectionCorrection(proposal: PreparedSectionCorrection, confirmedHash: string, host: CorrectionHost, writeProject: ProjectWriter) {
  if (!confirmedHash || confirmedHash !== proposal.proposalHash) throw new Error('The correction changed after preview. Preview and confirm it again.');
  let current: Project | null = null;
  const checkedHost = { ...host, readSaved: async (...args: Parameters<CorrectionHost['readSaved']>) => {
    const project = await host.readSaved(...args); current = project ? structuredClone(project) : null; return current;
  } };
  const fresh = await prepareSectionCorrection(proposal.reference, proposal.afterText, checkedHost);
  if (fresh.proposalHash !== confirmedHash || !sameRevision(fresh.binding, proposal.binding)) throw new Error('The saved input or correction changed. Nothing was applied; preview the current draft.');
  if (!current) throw new Error('The saved project is no longer available.');
  const project = current as Project;
  const { sectionId, componentId } = fresh.reference;
  const next: Project = { ...project, chapters: { ...project.chapters, [sectionId]: { ...(project.chapters[sectionId] as Record<string, unknown>), [componentId]: fresh.afterHtml } } };
  projectToDatabase(next);
  const saved = await writeProject(next);
  const savedValues = saved.chapters[sectionId] as Record<string, unknown> | undefined;
  if (saved.id !== project.id || saved.userId !== project.userId || saved.updatedAt === fresh.expectedUpdatedAt || savedValues?.[componentId] !== fresh.afterHtml) throw new Error('The correction save could not be confirmed. Keep this correction and reopen the saved project before retrying.');
  return saved;
}
