import { z } from 'zod';
import type { Project } from '@/types';
import { legacyDocumentRevisionSchema, sameRevision, type CurriculumPack, type LegacyDocumentRevision } from './contracts';
import { snapshotLegacyProject, verifyLegacySnapshot } from './legacySnapshot';

const DATABASE = 'uhpab-project-revision-trial';
const STORE = 'reviewInputs';
export const REVISION_TRIAL_LIMITS = { copiesPerProject: 20, bytesPerCopy: 32_000_000 } as const;
const identifier = z.string().min(1).max(200).refine(value => value.trim().length > 0);
const scopeSchema = z.object({ ownerId: identifier, projectId: identifier }).strict();
export type RevisionScope = z.infer<typeof scopeSchema>;
const recordSchema = z.object({
  schemaVersion: z.literal(1), ownerId: identifier, projectId: identifier, revisionId: identifier,
  capturedAt: z.string().datetime({ offset: true }), integrityHash: z.string().regex(/^[a-f0-9]{64}$/),
  inputId: z.string().regex(/^[a-f0-9]{64}$/),
  snapshot: legacyDocumentRevisionSchema,
}).strict();
export type ArchivedProjectRevision = z.infer<typeof recordSchema>;
export type SavedProjectReader = (scope: RevisionScope) => Promise<Project | null>;

const canonical = (value: unknown): unknown => Array.isArray(value) ? value.map(canonical)
  : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, item]) => [key, canonical(item)])) : value;
async function integrityHash(snapshot: LegacyDocumentRevision) {
  const bytes = new TextEncoder().encode(JSON.stringify(canonical(snapshot)));
  if (bytes.length > REVISION_TRIAL_LIMITS.bytesPerCopy) throw new Error('This saved copy exceeds the private trial budget. Your project and earlier copies are unchanged.');
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function verifyArchivedProjectRevision(input: unknown, scope: RevisionScope) {
  const record = recordSchema.parse(input);
  if (record.ownerId !== scope.ownerId || record.projectId !== scope.projectId ||
    record.snapshot.binding.ownerId !== scope.ownerId || record.snapshot.binding.projectId !== scope.projectId ||
    record.revisionId !== record.snapshot.binding.revisionId || record.inputId !== record.integrityHash) throw new Error('The saved copy belongs to a different owner or project.');
  const snapshot = await verifyLegacySnapshot(record.snapshot, scope.ownerId);
  if (await integrityHash(snapshot) !== record.integrityHash) throw new Error('The saved copy failed its integrity check. Your project has not been changed.');
  return Object.freeze({ ...record, snapshot });
}

export function revisionRelationship(left: LegacyDocumentRevision, right: LegacyDocumentRevision) {
  const a = left.binding, b = right.binding;
  if (a.ownerId !== b.ownerId || a.projectId !== b.projectId || a.documentId !== b.documentId) return 'unrelated' as const;
  if (a.curriculumPackId !== b.curriculumPackId || a.curriculumPackVersion !== b.curriculumPackVersion) return 'different-rules' as const;
  return sameRevision(a, b) ? 'same' as const : 'different-saved-copy' as const;
}

/** Device-only trial archive. Integrity hashes are not authentication or server authorisation. */
export function createProjectRevisionArchive(factory: IDBFactory | undefined = globalThis.indexedDB) {
  const open = () => new Promise<IDBDatabase>((resolve, reject) => {
    if (!factory) { reject(new Error('Saved-copy storage is unavailable in this browser. Your project has not changed.')); return; }
    const request = factory.open(DATABASE, 2);
    let blocked = false;
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(STORE, { keyPath: ['ownerId', 'projectId', 'inputId'] });
      store.createIndex('scope', ['ownerId', 'projectId']);
      // Preserve the first trial's store; copy entries without rewriting their payloads.
      if (request.result.objectStoreNames.contains('revisions')) {
        const cursor = request.transaction!.objectStore('revisions').openCursor();
        cursor.onsuccess = () => {
          if (!cursor.result) return;
          store.add({ ...cursor.result.value, inputId: cursor.result.value.integrityHash });
          cursor.result.continue();
        };
      }
    };
    request.onblocked = () => { blocked = true; reject(new Error('Close older saved-copy trial tabs and retry.')); };
    request.onerror = () => reject(new Error('The saved-copy archive could not be opened. Your project has not changed.'));
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) { db.close(); return; }
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });

  async function read(scope: RevisionScope, inputId?: string) {
    scope = scopeSchema.parse(scope);
    if (inputId !== undefined) identifier.parse(inputId);
    const db = await open();
    return new Promise<unknown[]>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly'), store = tx.objectStore(STORE);
      const request = inputId === undefined ? store.index('scope').getAll([scope.ownerId, scope.projectId], REVISION_TRIAL_LIMITS.copiesPerProject + 1) : store.get([scope.ownerId, scope.projectId, inputId]);
      let result: unknown[] = [];
      request.onsuccess = () => { result = inputId === undefined ? request.result : request.result ? [request.result] : []; };
      tx.oncomplete = () => { db.close(); resolve(result); };
      tx.onabort = tx.onerror = () => { db.close(); reject(new Error('Saved copies could not be read. Existing copies have not been replaced.')); };
    });
  }

  return {
    async capture(scope: RevisionScope, readSaved: SavedProjectReader, options: { expectedUpdatedAt?: string; curriculumPack?: CurriculumPack } = {}): Promise<ArchivedProjectRevision> {
      scope = scopeSchema.parse(scope);
      const { expectedUpdatedAt, curriculumPack } = options;
      if (expectedUpdatedAt !== undefined) z.string().datetime({ offset: true }).parse(expectedUpdatedAt);
      const saved = await readSaved({ ...scope });
      if (!saved || saved.id !== scope.projectId || saved.userId !== scope.ownerId) throw new Error('The saved project could not be found in its owner account. Nothing was archived.');
      if (expectedUpdatedAt !== undefined && saved.updatedAt !== expectedUpdatedAt) throw new Error('The saved project changed elsewhere. Reload its saved copy before pinning an input. Nothing was archived.');
      const snapshot = await snapshotLegacyProject(saved, scope.ownerId, curriculumPack);
      const inputId = await integrityHash(snapshot);
      const record: ArchivedProjectRevision = { schemaVersion: 1, ...scope, revisionId: snapshot.binding.revisionId,
        capturedAt: new Date().toISOString(), snapshot, integrityHash: inputId, inputId };
      const db = await open();
      // Crypto verification is outside the transaction so it cannot auto-close mid-write.
      const stored = await new Promise<unknown>((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite'), store = tx.objectStore(STORE);
        let result: unknown = record;
        let reason = 'The saved copy could not be kept on this device. Your project and earlier copies are unchanged.';
        const existing = store.get([scope.ownerId, scope.projectId, record.inputId]);
        existing.onsuccess = () => {
          if (existing.result) {
            if (existing.result.integrityHash !== record.integrityHash) { reason = 'An existing saved copy differs. It has not been overwritten.'; tx.abort(); return; }
            result = existing.result;
            return;
          }
          const count = store.index('scope').count([scope.ownerId, scope.projectId]);
          count.onsuccess = () => {
            if (count.result >= REVISION_TRIAL_LIMITS.copiesPerProject) { reason = 'The private trial has reached its saved-copy limit. Existing copies have not been deleted.'; tx.abort(); return; }
            store.add(record);
          };
        };
        tx.oncomplete = () => { db.close(); resolve(result); };
        tx.onabort = tx.onerror = () => { db.close(); reject(new Error(reason)); };
      });
      return verifyArchivedProjectRevision(stored, scope);
    },
    async get(scope: RevisionScope, inputId: string) {
      scope = scopeSchema.parse(scope);
      const records = await read(scope, inputId);
      return records.length ? verifyArchivedProjectRevision(records[0], scope) : null;
    },
    async list(scope: RevisionScope) {
      scope = scopeSchema.parse(scope);
      const records = await read(scope);
      if (records.length > REVISION_TRIAL_LIMITS.copiesPerProject) throw new Error('The private saved-copy archive exceeds its trial limit. Nothing has been removed.');
      const checked: ArchivedProjectRevision[] = [];
      for (const record of records) checked.push(await verifyArchivedProjectRevision(record, scope));
      return checked.sort((a, b) => Date.parse(b.capturedAt) - Date.parse(a.capturedAt));
    },
  };
}
