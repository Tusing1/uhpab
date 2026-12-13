import { z } from 'zod';
import { ACADEMIC_WRITING_VERSIONS, renderAcceptedWriting, type AcademicWritingReview, type EditorialDecision, type WritingReviewContext } from './academicWritingReview';
import { cloudArchiveHash as hash, cloudArchiveWireText as wire } from './researchWorkspace/wireIntegrity';
import { writingSourceContextSchema } from './writingSourceContext';

const DATABASE = 'uhpab-editorial-review-history';
const REVIEWS = 'reviews', EVENTS = 'decisions', HEADERS = 'reviewHeaders';
export const EDITORIAL_HISTORY_LIMITS = { reviewsPerAccount: 20, bytesPerReview: 12_000_000, accountBytes: 48_000_000, decisions: 20_000 } as const;
const digest = z.string().regex(/^[a-f0-9]{64}$/), owner = z.union([z.string().uuid(), z.string().regex(/^demo:[1-5]$/)]), tool = z.enum(['humanizer', 'content-improvement']);
const scopeSchema = z.object({ ownerId: owner, tool, reviewId: digest }).strict();
type Scope = z.infer<typeof scopeSchema>;
const contextSchema = z.object({ section: z.string().max(500).optional(), referenceText: z.string().max(500_000).optional(), referenceCoverage: z.enum(['complete', 'partial', 'not-supplied']).optional(), sourceMatch: writingSourceContextSchema.optional() }).strict();
// The current engine binds the supplied context's exact property order in its ID.
const retainedContext = z.unknown().transform((value): WritingReviewContext => { contextSchema.parse(value); return structuredClone(value) as WritingReviewContext; });
const reviewSchema = z.object({ version: z.enum(ACADEMIC_WRITING_VERSIONS), id: digest, sourceText: z.string().min(1).max(2_000_000), context: retainedContext,
  issues: z.array(z.object({ id: z.string().max(200), rule: z.string().max(100), start: z.number().int().min(0), end: z.number().int().min(0),
    before: z.string().max(2_000_000), replacement: z.string().max(2_000_000).nullable(), category: z.enum(['Clarity', 'Repetition', 'Structure', 'Evidence', 'Citation', 'Placeholder']),
    title: z.string().max(500), reason: z.string().max(2000) }).strict()).max(2000), warnings: z.array(z.string().max(2000)).max(20),
  method: z.literal('local-editorial-rules'), automaticallyApplied: z.literal(false) }).strict()
  .transform((value): AcademicWritingReview => ({ ...value, context: value.context, issues: value.issues.map(issue => ({ ...issue, replacement: issue.replacement ?? null })) }));
export { reviewSchema as retainedAcademicWritingReviewSchema };
const decisionSchema = z.object({ reviewId: digest, issueId: z.string().max(200), choice: z.enum(['accepted', 'rejected', 'pending']), sequence: z.number().int().min(1) }).strict();
const recordSchema = scopeSchema.extend({ format: z.literal(1), fileName: z.string().min(1).max(1000), review: reviewSchema,
  createdAt: z.string().datetime(), updatedAt: z.string().datetime(), baseHash: digest, head: digest, count: z.number().int().min(0).max(EDITORIAL_HISTORY_LIMITS.decisions), bytes: z.number().int().positive() }).strict();
const eventSchema = scopeSchema.extend({ sequence: z.number().int().min(1), decision: decisionSchema, previousHash: digest, hash: digest }).strict();
type Stored = z.infer<typeof recordSchema>;
export type EditorialHistoryTool = z.infer<typeof tool>;
export type EditorialHistoryItem = { ownerId: string; tool: EditorialHistoryTool; reviewId: string; fileName: string; createdAt: string; updatedAt: string; head: string; count: number };
export type RetainedEditorialReview = EditorialHistoryItem & { review: AcademicWritingReview; decisions: EditorialDecision[]; rendered: Awaited<ReturnType<typeof renderAcceptedWriting>> };
export class EditorialHistoryConflict extends Error { constructor() { super('This review has newer decisions in another tab. Reopen its saved history before saving again; neither copy was replaced.'); this.name = 'EditorialHistoryConflict'; } }
const key = (scope: Scope) => [scope.ownerId, scope.tool, scope.reviewId];
const basePayload = (row: Stored) => ({ format: row.format, ownerId: row.ownerId, tool: row.tool, reviewId: row.reviewId, fileName: row.fileName, review: row.review, createdAt: row.createdAt });
const header = (row: Stored): EditorialHistoryItem => ({ ownerId: row.ownerId, tool: row.tool, reviewId: row.reviewId, fileName: row.fileName,
  createdAt: row.createdAt, updatedAt: row.updatedAt, head: row.head, count: row.count });
const headerSchema = recordSchema.pick({ ownerId: true, tool: true, reviewId: true, fileName: true, createdAt: true, updatedAt: true, head: true, count: true, bytes: true, baseHash: true }).strict();
const indexHeader = (row: Stored) => ({ ...header(row), bytes: row.bytes, baseHash: row.baseHash });

/** Device persistence only: account scoping and integrity are not server authorization or encryption. No deletion API. */
export function createAcademicWritingHistory(factory: IDBFactory | undefined = globalThis.indexedDB) {
  const open = () => new Promise<IDBDatabase>((resolve, reject) => {
    if (!factory) { reject(new Error('Review history is unavailable on this device. Download your review instead.')); return; }
    const request = factory.open(DATABASE, 2); let blocked = false;
    request.onupgradeneeded = () => {
      if (blocked) { request.transaction!.abort(); return; }
      const db = request.result, tx = request.transaction!;
      if (!db.objectStoreNames.contains(REVIEWS)) { const reviews = db.createObjectStore(REVIEWS, { keyPath: ['ownerId', 'tool', 'reviewId'] }); reviews.createIndex('owner', 'ownerId'); }
      if (!db.objectStoreNames.contains(EVENTS)) { const events = db.createObjectStore(EVENTS, { keyPath: ['ownerId', 'tool', 'reviewId', 'sequence'] }); events.createIndex('review', ['ownerId', 'tool', 'reviewId']); }
      const headers = db.createObjectStore(HEADERS, { keyPath: ['ownerId', 'tool', 'reviewId'] }); headers.createIndex('owner', 'ownerId');
      const cursor = tx.objectStore(REVIEWS).openCursor();
      cursor.onsuccess = () => { if (!cursor.result) return; try { headers.add(headerSchema.parse(indexHeader(cursor.result.value))); cursor.result.continue(); } catch { tx.abort(); } };
    };
    request.onerror = () => reject(new Error('Review history could not open. Existing saved reviews were not changed.'));
    request.onblocked = () => { blocked = true; reject(new Error('Close older review tabs and retry saving history.')); };
    request.onsuccess = () => { const db = request.result; if (blocked) { db.close(); return; } db.onversionchange = () => db.close(); resolve(db); };
  });
  async function read(scope: Scope) {
    const db = await open();
    return new Promise<{ record: unknown; events: unknown[] }>((resolve, reject) => {
      const tx = db.transaction([REVIEWS, EVENTS], 'readonly');
      const record = tx.objectStore(REVIEWS).get(key(scope));
      const events = tx.objectStore(EVENTS).index('review').getAll(key(scope), EDITORIAL_HISTORY_LIMITS.decisions + 1);
      tx.oncomplete = () => { db.close(); resolve({ record: record.result, events: events.result }); };
      tx.onabort = tx.onerror = () => { db.close(); reject(new Error('Review history could not be read. The working text is unchanged.')); };
    });
  }
  async function verify(scope: Scope, raw: { record: unknown; events: unknown[] }): Promise<RetainedEditorialReview | null> {
    if (raw.record === undefined && !raw.events.length) return null;
    const row = recordSchema.parse(raw.record);
    if (wire(key(row)) !== wire(key(scope)) || row.review.id !== scope.reviewId || raw.events.length !== row.count
      || await hash(wire(basePayload(row))) !== row.baseHash) throw new Error('Saved review identity or integrity does not match. Nothing was restored.');
    const events = raw.events.map(value => eventSchema.parse(value)).sort((a, b) => a.sequence - b.sequence);
    let previousHash = row.baseHash;
    for (const [index, event] of events.entries()) {
      const { hash: eventHash, ...payload } = event;
      if (wire(key(event)) !== wire(key(scope)) || event.sequence !== index + 1 || event.decision.sequence !== event.sequence
        || event.previousHash !== previousHash || await hash(wire(payload)) !== eventHash) throw new Error('Saved decisions are incomplete or changed. Nothing was restored.');
      previousHash = eventHash;
    }
    if (previousHash !== row.head) throw new Error('Saved review head does not match its retained decisions.');
    const decisions = events.map(event => event.decision);
    if (row.bytes !== new TextEncoder().encode(wire({ base: basePayload(row), decisions })).byteLength || row.bytes > EDITORIAL_HISTORY_LIMITS.bytesPerReview) throw new Error('Saved review size does not match its retained evidence.');
    const rendered = await renderAcceptedWriting(row.review, decisions);
    return { ...header(row), review: structuredClone(row.review), decisions: structuredClone(decisions), rendered };
  }
  return {
    async get(ownerId: string, currentTool: EditorialHistoryTool, reviewId: string) {
      const scope = scopeSchema.parse({ ownerId, tool: currentTool, reviewId }); return verify(scope, await read(scope));
    },
    async list(ownerId: string, currentTool: EditorialHistoryTool): Promise<EditorialHistoryItem[]> {
      owner.parse(ownerId); tool.parse(currentTool);
      const db = await open();
      const rows = await new Promise<unknown[]>((resolve, reject) => {
        const tx = db.transaction(HEADERS, 'readonly'), request = tx.objectStore(HEADERS).index('owner').getAll(ownerId, EDITORIAL_HISTORY_LIMITS.reviewsPerAccount + 1);
        tx.oncomplete = () => { db.close(); resolve(request.result); };
        tx.onabort = tx.onerror = () => { db.close(); reject(new Error('Saved review list is unavailable.')); };
      });
      if (rows.length > EDITORIAL_HISTORY_LIMITS.reviewsPerAccount) throw new Error('Saved history exceeds its device limit. No reviews were removed.');
      return rows.map(raw => headerSchema.parse(raw)).filter(row => row.ownerId === ownerId && row.tool === currentTool).map(row => ({ ownerId: row.ownerId, tool: row.tool, reviewId: row.reviewId,
        fileName: row.fileName, createdAt: row.createdAt, updatedAt: row.updatedAt, head: row.head, count: row.count }))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    async save(ownerId: string, currentTool: EditorialHistoryTool, input: { review: AcademicWritingReview; decisions: EditorialDecision[]; fileName: string }, expectedHead?: string) {
      const review = reviewSchema.parse(input.review), decisions = z.array(decisionSchema).max(EDITORIAL_HISTORY_LIMITS.decisions).parse(input.decisions);
      const scope = scopeSchema.parse({ ownerId, tool: currentTool, reviewId: review.id });
      const raw = await read(scope), existing = await verify(scope, raw), current = raw.record === undefined ? null : recordSchema.parse(raw.record);
      await renderAcceptedWriting(review, decisions);
      const now = new Date().toISOString();
      const row: Stored = current ? structuredClone(current) : recordSchema.parse({ ...scope, format: 1, fileName: input.fileName, review, createdAt: now, updatedAt: now,
        baseHash: '0'.repeat(64), head: '0'.repeat(64), count: 0, bytes: 1 });
      if (existing && (wire(existing.review) !== wire(review) || decisions.length < existing.decisions.length
        || wire(decisions.slice(0, existing.decisions.length)) !== wire(existing.decisions))) throw new EditorialHistoryConflict();
      if (existing && decisions.length === existing.decisions.length) return existing;
      if (existing && expectedHead !== existing.head) throw new EditorialHistoryConflict();
      if (!existing && expectedHead !== undefined) throw new EditorialHistoryConflict();
      if (!current) row.baseHash = await hash(wire(basePayload(row)));
      let previousHash = current?.head ?? row.baseHash;
      const additions = [];
      for (const decision of decisions.slice(current?.count ?? 0)) {
        const payload = { ...scope, sequence: decision.sequence, decision, previousHash };
        const event = { ...payload, hash: await hash(wire(payload)) }; additions.push(event); previousHash = event.hash;
      }
      row.head = previousHash; row.count = decisions.length; row.updatedAt = now;
      row.bytes = new TextEncoder().encode(wire({ base: basePayload(row), decisions })).byteLength;
      if (row.bytes > EDITORIAL_HISTORY_LIMITS.bytesPerReview) throw new Error('This review exceeds the device-history size limit. Download it; earlier reviews were not changed.');
      const db = await open();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([REVIEWS, EVENTS, HEADERS], 'readwrite'), store = tx.objectStore(REVIEWS), headers = tx.objectStore(HEADERS);
        let reason: Error = new Error('History was not saved on this device. Download your current review; earlier copies are unchanged.');
        const latest = store.get(key(scope));
        latest.onsuccess = () => {
          if (wire(latest.result ?? null) !== wire(current)) { reason = new EditorialHistoryConflict(); tx.abort(); return; }
          const currentHeader = headers.get(key(scope));
          currentHeader.onsuccess = () => {
            try {
              const existingHeader = currentHeader.result === undefined ? null : headerSchema.parse(currentHeader.result);
              if (wire(existingHeader) !== wire(current ? indexHeader(current) : null)) throw new Error('Summary mismatch');
            } catch { reason = new EditorialHistoryConflict(); tx.abort(); return; }
            const accounts = headers.index('owner').getAll(ownerId, EDITORIAL_HISTORY_LIMITS.reviewsPerAccount + 1);
            accounts.onsuccess = () => {
              try {
                const saved = accounts.result.map(value => headerSchema.parse(value));
                if ((!current && saved.length >= EDITORIAL_HISTORY_LIMITS.reviewsPerAccount)
                  || saved.reduce((sum, value) => sum + value.bytes, 0) - (current?.bytes ?? 0) + row.bytes > EDITORIAL_HISTORY_LIMITS.accountBytes) {
                  reason = new Error('Device-history capacity reached. Download this review; existing copies have not been deleted.'); tx.abort(); return;
                }
                store.put(row); headers.put(indexHeader(row)); for (const event of additions) tx.objectStore(EVENTS).add(event);
              } catch { tx.abort(); }
            };
          };
        };
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onabort = tx.onerror = () => { db.close(); reject(reason); };
      });
      const restored = await verify(scope, await read(scope));
      if (!restored) throw new Error('The saved review could not be verified.');
      return restored;
    },
  };
}
