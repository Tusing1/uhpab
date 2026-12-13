import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import type { Project } from '@/types';
import { projectFromDatabase, projectToDatabase } from './projectPersistence';

export class ProjectConflictError extends Error {
  constructor() {
    super('This project changed elsewhere or is no longer available. Your draft is still here. Download a copy before reloading.');
    this.name = 'ProjectConflictError';
  }
}

function assertOwner(project: Project, ownerId: string) {
  if (!ownerId || project.userId !== ownerId) throw new Error('Sign in to the project owner account before saving.');
  if (!project.updatedAt || !Number.isFinite(Date.parse(project.updatedAt))) throw new Error('The saved project version is missing. Reload the project before editing.');
}

export function projectUpdatePayload(project: Project) {
  const row = projectToDatabase(project);
  // Identity, affiliation, document type and creation date are not manuscript edits.
  return {
    title: row.title,
    progress: row.progress,
    chapters: row.chapters,
    preliminary_pages: row.preliminary_pages,
    imported_from: row.imported_from,
    plagiarism_score: row.plagiarism_score,
    updated_at: new Date().toISOString(),
  };
}

export async function saveCloudProject(client: SupabaseClient<Database>, project: Project, ownerId: string) {
  assertOwner(project, ownerId);
  const { data, error } = await client.from('projects').update(projectUpdatePayload(project))
    .eq('id', project.id).eq('user_id', ownerId).eq('updated_at', project.updatedAt).select('*').maybeSingle();
  if (error) throw new Error('The project save could not be confirmed. Your draft is still here; check your connection before retrying.');
  if (!data) throw new ProjectConflictError();
  const saved = projectFromDatabase(data);
  if (saved.id !== project.id || saved.userId !== ownerId || saved.updatedAt === project.updatedAt) throw new Error('The saved project version could not be confirmed. Keep your draft and reopen the project to check.');
  return saved;
}

const storageKey = (ownerId: string) => `projects_${ownerId}`;

export function readCurrentProjectId(storage: Pick<Storage, 'getItem'> | (() => Pick<Storage, 'getItem'>)): string | null {
  try { return (typeof storage === 'function' ? storage() : storage).getItem('currentProjectId'); } catch { return null; }
}

export function rememberCurrentProject(storage: Pick<Storage, 'setItem'> | (() => Pick<Storage, 'setItem'>), id: string): boolean {
  try { (typeof storage === 'function' ? storage() : storage).setItem('currentProjectId', id); return true; } catch { return false; }
}

export function projectSaveLabel(ownerId: string, cloudConfigured: boolean): string {
  return cloudConfigured && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ownerId)
    ? 'Saved to your account' : 'Saved in this browser';
}

export function readStoredProjects(storage: Pick<Storage, 'getItem'>, ownerId: string): Project[] {
  const raw = storage.getItem(storageKey(ownerId));
  if (!raw) return [];
  const records: unknown = JSON.parse(raw);
  if (!Array.isArray(records)) throw new Error('Browser projects could not be read. Existing data has not been replaced.');
  return records.map(record => {
    if (!record || typeof record !== 'object' || typeof record.id !== 'string' || record.userId !== ownerId) throw new Error('A browser project has an invalid owner or identity. Existing data has not been replaced.');
    // Validate known fields, but return the original record to preserve future metadata.
    projectFromDatabase(projectToDatabase(record as Project));
    return record as Project;
  });
}

export async function mutateStoredProjects(ownerId: string, change: (current: Project[]) => Project[]) {
  if (!ownerId || typeof navigator === 'undefined' || !navigator.locks) throw new Error('Safe browser saving is unavailable here. Download your writing before leaving.');
  return navigator.locks.request(`uhpab-projects:${ownerId}`, () => {
    const next = change(readStoredProjects(window.localStorage, ownerId));
    if (next.some(project => project.userId !== ownerId)) throw new Error('Project owner differs. Nothing was saved.');
    window.localStorage.setItem(storageKey(ownerId), JSON.stringify(next));
    return next;
  });
}

export function replaceStoredProject(current: Project[], incoming: Project, ownerId: string): Project[] {
  assertOwner(incoming, ownerId);
  const previous = current.find(project => project.id === incoming.id);
  if (!previous || previous.userId !== ownerId || previous.updatedAt !== incoming.updatedAt) throw new ProjectConflictError();
  projectToDatabase(incoming);
  const updatedAt = new Date(Math.max(Date.now(), Date.parse(previous.updatedAt) + 1)).toISOString();
  return current.map(project => project.id === incoming.id ? { ...incoming, updatedAt } : project);
}
