import { z } from 'zod';
import { ACADEMIC_WRITING_VERSIONS, reviewAcademicWriting, type AcademicWritingReview, type WritingReviewContext } from './academicWritingReview';
import { writingSourceContextSchema } from './writingSourceContext';
import { retainedAcademicWritingReviewSchema } from './academicWritingHistory';
import { cloudArchiveHash as hash, cloudArchiveWireText as wire } from './researchWorkspace/wireIntegrity';

const DATABASE = 'uhpab-editorial-review-jobs', JOBS = 'jobs', HEADERS = 'headers';
export const EDITORIAL_JOB_VERSION = 'device-editorial-review-job-1';
export const EDITORIAL_JOB_LIMITS = { jobsPerAccount: 10, jobBytes: 24_000_000, accountBytes: 96_000_000, leaseMs: 120_000 } as const;
const digest = z.string().regex(/^[a-f0-9]{64}$/), owner = z.union([z.string().uuid(), z.string().regex(/^demo:[1-5]$/)]), tool = z.enum(['humanizer', 'content-improvement']);
const contextSchema = z.object({ section: z.string().max(500).optional(), referenceText: z.string().max(500_000).optional(), referenceCoverage: z.enum(['complete', 'partial', 'not-supplied']).optional(), sourceMatch: writingSourceContextSchema.optional() }).strict();
const inputSchema = z.object({ version: z.literal(EDITORIAL_JOB_VERSION), engineVersion: z.enum(ACADEMIC_WRITING_VERSIONS), text: z.string().min(1).max(2_000_000).refine(value => !!value.trim()),
  context: z.unknown().transform((value): WritingReviewContext => { contextSchema.parse(value); return structuredClone(value) as WritingReviewContext; }),
  fileName: z.string().min(1).max(1000), coverageNote: z.string().max(2000).nullable() }).strict();
export type EditorialJobInput = z.infer<typeof inputSchema>;
const state = z.enum(['queued', 'running', 'completed', 'failed', 'cancelled']);
const event = z.object({ revision: z.number().int().min(0), state, attempt: z.string().uuid().nullable(), at: z.string().datetime() }).strict();
const rowSchema = z.object({ ownerId: owner, tool, id: digest, input: inputSchema, state, revision: z.number().int().min(0).max(1000),
  attempt: z.string().uuid().nullable(), leaseUntil: z.number().finite().nullable(), createdAt: z.string().datetime(), updatedAt: z.string().datetime(),
  review: retainedAcademicWritingReviewSchema.nullable(), error: z.string().max(1000).nullable(), transitions: z.array(event).min(1).max(1001),
  bytes: z.number().int().positive().max(EDITORIAL_JOB_LIMITS.jobBytes), integrity: digest }).strict();
export type EditorialJob = z.infer<typeof rowSchema>;
const headerSchema = rowSchema.pick({ ownerId: true, tool: true, id: true, state: true, revision: true, leaseUntil: true, createdAt: true, updatedAt: true, bytes: true, integrity: true })
  .extend({ fileName: z.string().min(1).max(1000) }).strict();
export type EditorialJobHeader = z.infer<typeof headerSchema>;
const header = (row: EditorialJob): EditorialJobHeader => ({ ownerId: row.ownerId, tool: row.tool, id: row.id, state: row.state, revision: row.revision, leaseUntil: row.leaseUntil,
  createdAt: row.createdAt, updatedAt: row.updatedAt, bytes: row.bytes, integrity: row.integrity, fileName: row.input.fileName });
const key = (row: Pick<EditorialJob, 'ownerId' | 'tool' | 'id'>) => [row.ownerId, row.tool, row.id];
const payload = ({ integrity: _, ...row }: EditorialJob) => row;
const size = (row: EditorialJob) => new TextEncoder().encode(JSON.stringify({ input: row.input, review: row.review, transitions: row.transitions, error: row.error })).byteLength;
// Context order remains part of the current engine's identity; do not canonicalize it away.
const inputId = (input: EditorialJobInput) => hash(JSON.stringify(input));
export class EditorialJobConflict extends Error { constructor(message = 'This review job changed in another tab. Reopen it; nothing was overwritten.') { super(message); this.name = 'EditorialJobConflict'; } }

/** Optional device-only review inputs/results. No decisions, project writes, cloud transport or deletion. */
export function createAcademicWritingJobs(factory: IDBFactory | undefined = globalThis.indexedDB, now: () => number = Date.now) {
  const open = () => new Promise<IDBDatabase>((resolve, reject) => {
    if (!factory) { reject(new Error('Device review recovery is unavailable. Turn off retention for a tab-only review.')); return; }
    const request = factory.open(DATABASE, 1); let blocked = false;
    request.onupgradeneeded = () => {
      if (blocked) { request.transaction!.abort(); return; }
      request.result.createObjectStore(JOBS, { keyPath: ['ownerId', 'tool', 'id'] });
      const headers = request.result.createObjectStore(HEADERS, { keyPath: ['ownerId', 'tool', 'id'] }); headers.createIndex('owner', 'ownerId');
    };
    request.onerror = () => reject(new Error('Review recovery could not open. Earlier retained work was not changed.'));
    request.onblocked = () => { blocked = true; reject(new Error('Close older writing-review tabs and retry.')); };
    request.onsuccess = () => { const db = request.result; if (blocked) { db.close(); return; } db.onversionchange = () => db.close(); resolve(db); };
  });
  async function get(ownerId: string, currentTool: EditorialJob['tool'], id: string): Promise<EditorialJob | null> {
    owner.parse(ownerId); tool.parse(currentTool); digest.parse(id);
    const db = await open();
    const raw = await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(JOBS, 'readonly'), request = tx.objectStore(JOBS).get([ownerId, currentTool, id]);
      tx.oncomplete = () => { db.close(); resolve(request.result); }; tx.onabort = tx.onerror = () => { db.close(); reject(new Error('Retained review job could not be read.')); };
    });
    if (raw === undefined) return null;
    const row = rowSchema.parse(raw), last = row.transitions.at(-1)!;
    const validEdges: Record<EditorialJob['state'], EditorialJob['state'][]> = { queued: ['running'], running: ['running', 'completed', 'failed', 'cancelled'], completed: [], failed: ['running'], cancelled: ['running'] };
    if (row.ownerId !== ownerId || row.tool !== currentTool || row.id !== id || await inputId(row.input) !== id || await hash(wire(payload(row))) !== row.integrity || size(row) !== row.bytes
      || (row.state === 'completed') !== !!row.review || (row.state === 'running') !== (row.attempt !== null && row.leaseUntil !== null)
      || (row.state !== 'running' && (row.attempt !== null || row.leaseUntil !== null))
      || (['failed', 'cancelled'].includes(row.state) ? row.error === null : row.error !== null)
      || row.transitions.length !== row.revision + 1 || row.transitions.some((item, index) => item.revision !== index) || last.state !== row.state || last.attempt !== row.attempt
      || row.transitions[0].state !== 'queued' || row.transitions[0].attempt !== null || row.transitions[0].at !== row.createdAt || last.at !== row.updatedAt
      || row.transitions.some((item, index) => (index > 0 && !validEdges[row.transitions[index - 1].state].includes(item.state)) || (item.state === 'running') !== (item.attempt !== null))
      || (row.review && (row.review.sourceText !== row.input.text || JSON.stringify(row.review.context) !== JSON.stringify(row.input.context) || row.review.version !== row.input.engineVersion)))
      throw new Error('Retained review identity, state or integrity failed. Nothing was restored.');
    if (row.review && row.review.id !== await hash(JSON.stringify({ version: row.input.engineVersion, sourceText: row.input.text, context: row.input.context })))
      throw new Error('Retained review result identity differs from its exact input.');
    return row;
  }
  async function write(row: EditorialJob, previous: EditorialJob | null) {
    row.bytes = size(row); if (row.bytes > EDITORIAL_JOB_LIMITS.jobBytes) throw new Error('This review job exceeds the 24 MB device limit. Earlier work was not deleted.');
    row.integrity = await hash(wire(payload(row))); rowSchema.parse(row);
    const db = await open();
    return new Promise<EditorialJob>((resolve, reject) => {
      const tx = db.transaction([JOBS, HEADERS], 'readwrite'), jobs = tx.objectStore(JOBS), headers = tx.objectStore(HEADERS), current = jobs.get(key(row));
      let reason: Error = new Error('Review recovery state was not saved. Earlier work is unchanged.');
      current.onsuccess = () => {
        if ((current.result?.integrity ?? null) !== (previous?.integrity ?? null)) { reason = new EditorialJobConflict(); tx.abort(); return; }
        const summary = headers.get(key(row)); summary.onsuccess = () => {
          try { if (wire(summary.result === undefined ? null : headerSchema.parse(summary.result)) !== wire(previous ? header(previous) : null)) throw new Error('Summary mismatch'); }
          catch { reason = new EditorialJobConflict('Review history summary differs. Nothing was replaced.'); tx.abort(); return; }
          const all = headers.index('owner').getAll(row.ownerId, EDITORIAL_JOB_LIMITS.jobsPerAccount + 1);
          all.onsuccess = () => { try {
            const rows = all.result.map(raw => headerSchema.parse(raw));
            if ((!previous && rows.length >= EDITORIAL_JOB_LIMITS.jobsPerAccount) || rows.reduce((sum, item) => sum + item.bytes, 0) - (previous?.bytes ?? 0) + row.bytes > EDITORIAL_JOB_LIMITS.accountBytes) {
              reason = new Error('Device review-job capacity reached. Earlier jobs were not deleted. Turn off retention for a tab-only review.'); tx.abort(); return;
            }
            jobs.put(row); headers.put(header(row));
          } catch { tx.abort(); } };
        };
      };
      tx.oncomplete = () => { db.close(); resolve(structuredClone(row)); }; tx.onabort = tx.onerror = () => { db.close(); reject(reason); };
    });
  }
  async function transition(ownerId: string, currentTool: EditorialJob['tool'], id: string, revision: number, change: (row: EditorialJob) => void | Promise<void>) {
    const prior = await get(ownerId, currentTool, id); if (!prior || prior.revision !== revision) throw new EditorialJobConflict();
    if (revision >= 1000) throw new Error('This job reached its retained transition limit. Earlier events remain intact.');
    const row = structuredClone(prior); await change(row); row.revision++; row.updatedAt = new Date(now()).toISOString();
    row.transitions.push({ revision: row.revision, state: row.state, attempt: row.attempt, at: row.updatedAt }); return write(row, prior);
  }
  return {
    get,
    async list(ownerId: string, currentTool: EditorialJob['tool']): Promise<EditorialJobHeader[]> {
      owner.parse(ownerId); tool.parse(currentTool); const db = await open();
      const rows = await new Promise<unknown[]>((resolve, reject) => { const tx = db.transaction(HEADERS, 'readonly'), request = tx.objectStore(HEADERS).index('owner').getAll(ownerId, EDITORIAL_JOB_LIMITS.jobsPerAccount + 1);
        tx.oncomplete = () => { db.close(); resolve(request.result); }; tx.onabort = tx.onerror = () => { db.close(); reject(new Error('Retained review job list is unavailable.')); }; });
      if (rows.length > EDITORIAL_JOB_LIMITS.jobsPerAccount) throw new Error('Retained review-job capacity is inconsistent. Nothing was deleted.');
      return rows.map(raw => headerSchema.parse(raw)).filter(row => row.ownerId === ownerId && row.tool === currentTool).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    async create(ownerId: string, currentTool: EditorialJob['tool'], raw: EditorialJobInput) {
      owner.parse(ownerId); tool.parse(currentTool); const input = inputSchema.parse(raw), id = await inputId(input), previous = await get(ownerId, currentTool, id); if (previous) return previous;
      const at = new Date(now()).toISOString();
      return write({ ownerId, tool: currentTool, id, input, state: 'queued', revision: 0, attempt: null, leaseUntil: null, createdAt: at, updatedAt: at, review: null, error: null,
        transitions: [{ revision: 0, state: 'queued', attempt: null, at }], bytes: 1, integrity: '0'.repeat(64) }, null);
    },
    claim(ownerId: string, currentTool: EditorialJob['tool'], id: string, revision: number) {
      return transition(ownerId, currentTool, id, revision, row => {
        if (row.review) throw new EditorialJobConflict('This review already has a retained result. Reopen it without reviewing again.');
        if (row.state === 'running' && row.leaseUntil! > now()) throw new EditorialJobConflict('This review may still be running in another tab. Its two-minute recovery window must expire before retrying.');
        row.state = 'running'; row.attempt = crypto.randomUUID(); row.leaseUntil = now() + EDITORIAL_JOB_LIMITS.leaseMs; row.error = null;
      });
    },
    finish(ownerId: string, currentTool: EditorialJob['tool'], id: string, revision: number, attempt: string, review: AcademicWritingReview) {
      return transition(ownerId, currentTool, id, revision, async row => {
        if (row.state !== 'running' || row.attempt !== attempt) throw new EditorialJobConflict();
        const verified = await reviewAcademicWriting(row.input.text, row.input.context, row.input.engineVersion);
        if (wire(review) !== wire(verified)) throw new Error('The review result differs from its exact retained input. No result was saved.');
        row.review = structuredClone(verified); row.state = 'completed'; row.attempt = null; row.leaseUntil = null; row.error = null;
      });
    },
    stop(ownerId: string, currentTool: EditorialJob['tool'], id: string, revision: number, attempt: string, status: 'failed' | 'cancelled', message: string) {
      return transition(ownerId, currentTool, id, revision, row => {
        if (row.state !== 'running' || row.attempt !== attempt || !['failed', 'cancelled'].includes(status)) throw new EditorialJobConflict();
        row.state = status; row.attempt = null; row.leaseUntil = null; row.error = message.slice(0, 1000);
      });
    },
  };
}
