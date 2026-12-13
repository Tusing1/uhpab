import type { Project } from '@/types';
import { projectToDatabase } from '@/lib/projectPersistence';
import { regionalDiplomaPack } from './curriculumPacks';
import { curriculumPackSchema, legacyDocumentRevisionSchema, type CurriculumPack, type LegacyDocumentRevision } from './contracts';

const canonical = (value: unknown): unknown => Array.isArray(value) ? value.map(canonical)
  : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, item]) => [key, canonical(item)])) : value;

async function hashPayload(payload: unknown) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(canonical(payload))));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function snapshotPayloadMatchesProject(snapshot: LegacyDocumentRevision, project: Project) {
  return JSON.stringify(canonical(snapshot.original)) === JSON.stringify(canonical(projectToDatabase(project)));
}

function freezeDeep<T>(value: T): T {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freezeDeep);
    Object.freeze(value);
  }
  return value;
}

/** Read-only snapshot of the entire legacy payload; never converts or writes a live project. */
export async function snapshotLegacyProject(project: Project, ownerId: string, pack: CurriculumPack = regionalDiplomaPack) {
  if (!ownerId || project.userId !== ownerId) throw new Error('Only the project owner can create this trial snapshot.');
  const policy = curriculumPackSchema.parse(pack);
  if (!policy.documents.some(document => document.type === project.type)) throw new Error('The document type is not covered by this curriculum pack.');
  const original = projectToDatabase(project);
  const payload = JSON.parse(JSON.stringify(original));
  const contentHash = await hashPayload(payload);
  return freezeDeep(legacyDocumentRevisionSchema.parse({
    schemaVersion: 1, representation: 'legacy-project-json', createdAt: project.updatedAt, original: payload,
    binding: { ownerId, projectId: project.id, documentId: `legacy:${project.id}:${project.type}`, revisionId: `legacy:${contentHash}`, contentHash, curriculumPackId: policy.id, curriculumPackVersion: policy.version },
  }));
}

/** Integrity check, not server authorisation: the host must authenticate expectedOwnerId. */
export async function verifyLegacySnapshot(input: unknown, expectedOwnerId: string) {
  const snapshot = legacyDocumentRevisionSchema.parse(input);
  if (!expectedOwnerId || snapshot.binding.ownerId !== expectedOwnerId) throw new Error('Snapshot owner differs.');
  const digest = await hashPayload(snapshot.original);
  if (digest !== snapshot.binding.contentHash || snapshot.binding.revisionId !== `legacy:${digest}`) throw new Error('Snapshot content or revision changed.');
  if (snapshot.binding.documentId !== `legacy:${snapshot.binding.projectId}:${snapshot.original.type}`) throw new Error('Snapshot document differs.');
  return freezeDeep(snapshot);
}
