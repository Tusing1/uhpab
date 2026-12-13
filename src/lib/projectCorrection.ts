import { z } from 'zod';
import type { Project } from '@/types';
import { recalculateWritingProgress, writingSections } from './projectWritingFlow';

const key = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
export const projectSectionSourceSchema = z.object({
  ownerId: key, projectId: key, section: key, component: key,
  updatedAt: z.string().datetime({ offset: true }), digest: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();
export type ProjectSectionSource = z.infer<typeof projectSectionSourceSchema>;
export type ProjectReviewSource = Pick<ProjectSectionSource, 'ownerId' | 'projectId' | 'updatedAt'>;

export function sectionContainsQuotedEvidence(text: string, snippet: string) {
  const normalize = (value: string) => value.replace(/\s+/g, ' ').trim();
  const quoted = normalize(snippet.replace(/^\.\.\./, '').replace(/\.\.\.$/, ''));
  const section = normalize(text);
  if (quoted.length < 40 || section.length < 40) return false;
  if (section.includes(quoted) || quoted.includes(section)) return true;
  // Extraction may prepend a heading fragment to a truncated section opening.
  // Require the full remaining quote to match the section's exact opening, not fuzzy similarity.
  const start = section.length >= 80 ? quoted.indexOf(section.slice(0, 80)) : -1;
  return start >= 0 && section.startsWith(quoted.slice(start));
}

export const sectionEditorUrl = (source: Pick<ProjectSectionSource, 'projectId' | 'section' | 'component'>) =>
  `/projects/${encodeURIComponent(source.projectId)}/edit?section=${encodeURIComponent(source.section)}&component=${encodeURIComponent(source.component)}`;

function sectionHtml(project: Project, section: string, component: string): string {
  if (!['preliminaryPages', 'chapter1', 'chapter2', 'chapter3', 'chapter4', 'chapter5', 'references', 'appendices'].includes(section)) throw new Error('Choose a manuscript section.');
  if (!writingSections(project.type, section).some(([id]) => id === component)) throw new Error('This section is not part of the saved document.');
  const data = project.chapters[section];
  const value = data && typeof data === 'object' && Object.prototype.hasOwnProperty.call(data, component) ? (data as Record<string, unknown>)[component] : null;
  if (typeof value !== 'string' || !value.trim()) throw new Error('Write and save this section before improving it.');
  return value;
}

export function correctionText(html: string): string {
  // Rich manuscript structures must stay in the editor, not be flattened into prose.
  const doc = new DOMParser().parseFromString(html, 'text/html');
  if (doc.head?.childNodes.length) throw new Error('This section contains document formatting. Edit it in the manuscript to preserve it.');
  const read = (node: Node): string => {
    if (node.nodeType === 3) return node.nodeValue || '';
    const name = node.nodeName.toLowerCase();
    if (!['body', 'p', 'br'].includes(name) || (node as Element).attributes.length) {
      throw new Error('This section contains formatting, citations, tables or images. Edit it in the manuscript so those are preserved.');
    }
    return Array.from(node.childNodes).map(read).join('') + (name === 'p' ? '\n\n' : name === 'br' ? '\n' : '');
  };
  const text = read(doc.body).trim();
  if (!text || text.length > 50000) throw new Error('Use a saved prose section of up to 50,000 characters.');
  return text;
}

const digest = async (value: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))))
  .map(byte => byte.toString(16).padStart(2, '0')).join('');

export async function captureProjectSection(project: Project, ownerId: string, section: string, component: string) {
  if (project.userId !== ownerId) throw new Error('Open the project in its owner account.');
  const html = sectionHtml(project, section, component);
  const text = correctionText(html);
  const source = projectSectionSourceSchema.parse({ ownerId, projectId: project.id, section, component, updatedAt: project.updatedAt, digest: await digest(html) });
  return { source, text };
}

export async function prepareProjectCorrection(project: Project, ownerId: string, input: ProjectSectionSource, originalText: string, improvedText: string) {
  const reference = projectSectionSourceSchema.parse(input);
  if (reference.ownerId !== ownerId || project.id !== reference.projectId || project.updatedAt !== reference.updatedAt) {
    throw new Error('The saved project has changed. Reopen the section to review its latest version. Your suggestion has been kept here.');
  }
  const current = await captureProjectSection(project, ownerId, reference.section, reference.component);
  if (current.source.digest !== reference.digest || current.text !== originalText) throw new Error('The source text no longer matches this review. Nothing was saved.');
  if (!improvedText.trim() || improvedText.length > 50000 || improvedText === originalText) throw new Error('There is no changed text to save.');
  const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const html = improvedText.trim().split(/\n\s*\n/).map(paragraph => `<p>${escape(paragraph).replace(/\n/g, '<br>')}</p>`).join('');
  const token = await digest(JSON.stringify([reference, originalText, improvedText]));
  return { token, html, originalText, improvedText, source: reference };
}

export async function applyProjectCorrection(
  input: { source: ProjectSectionSource; originalText: string; improvedText: string; confirmedToken: string },
  ownerId: string, read: (id: string) => Promise<Project | null>, write: (project: Project) => Promise<Project>,
) {
  const project = await read(input.source.projectId);
  if (!project) throw new Error('The saved project is unavailable. Nothing was changed.');
  const proposal = await prepareProjectCorrection(project, ownerId, input.source, input.originalText, input.improvedText);
  if (proposal.token !== input.confirmedToken) throw new Error('The suggestion changed. Preview it again before saving.');
  const { section, component } = proposal.source;
  const reviews = { ...(project.chapters._sectionReviews as Record<string, string> | undefined) };
  delete reviews[`${section}.${component}`];
  const next: Project = { ...project, chapters: { ...project.chapters,
    [section]: { ...(project.chapters[section] as Record<string, unknown>), [component]: proposal.html }, _sectionReviews: reviews,
  }, progress: { ...project.progress, [section]: 0 } };
  const progress = recalculateWritingProgress({ title: next.title, chapters: next.chapters, progress: next.progress }, next.type).progress;
  next.progress = { ...project.progress, [section]: progress[section] };
  // The existing writer performs the final compare-and-save, including cross-tab conflicts.
  return write(next);
}
