import { z } from 'zod';
import { compareSuppliedSources, ORIGINALITY_COMPARISON_VERSION, STANDARD_PHRASE_VERSION, comparisonDocument, validateComparisonFlow, type ComparisonDocument, type SuppliedSourceReport } from './originalityComparison';
import type { ExtractedDocumentText } from './documentTextExtraction';
import { PAGE_ANCHOR_VERSION, pdfTextCoverage, type ExtractedPdfPage } from './documentPageAnchors';
import { cloudArchiveHash as hash, cloudArchiveWireText as wire } from './researchWorkspace/wireIntegrity';
import { comparisonPolicySchema, comparisonScoringSchema } from './originalityScoringPolicy';
import { NEAR_MATCH_VERSION, nearMatchingSchema } from './originalityNearMatching';
import { inspectPdfReadingFlow, PDF_FLOW_REASONS, PDF_FLOW_VERSION } from './pdfReadingFlow';

const DATABASE = 'uhpab-supplied-source-jobs', STORE = 'jobs', HEADERS = 'jobHeaders';
export const SOURCE_JOB_LIMITS = { jobsPerAccount: 10, inputBytes: 96_000_000, fileBytes: 25_000_000, accountBytes: 384_000_000, leaseMs: 120_000 } as const;
export const SOURCE_JOB_VERSION = 'device-supplied-source-job-1';
const digest = z.string().regex(/^[a-f0-9]{64}$/), owner = z.union([z.string().uuid(), z.string().regex(/^demo:[1-5]$/)]);
const flowCuts = z.array(z.number().int().min(0).max(8_000_000)).max(100_002);
const flowReasons = z.array(z.enum(PDF_FLOW_REASONS)).max(PDF_FLOW_REASONS.length);
const readingFlow = z.object({ version: z.literal(PDF_FLOW_VERSION), breakOffsets: flowCuts, reasons: flowReasons, readingOrderVerified: z.literal(false) }).strict();
const docSchema = z.object({ id: z.string().min(1).max(200), name: z.string().min(1).max(1000), sourceSha256: digest.nullable(), extractionVersion: z.string().max(200).nullable(),
  segments: z.array(z.object({ pageNumber: z.number().int().min(1).max(500).nullable(), text: z.string().max(8_000_000), flowBreaks: flowCuts.optional() }).strict()).min(1).max(500),
  partial: z.boolean(), textScope: z.enum(['embedded-pdf-text', 'extracted-word-text', 'supplied-text']),
  pdfFlow: z.object({ version: z.literal(PDF_FLOW_VERSION), flaggedPages: z.array(z.object({ pageNumber: z.number().int().min(1).max(500), reasons: flowReasons }).strict()).max(500) }).strict().optional() }).strict().transform(value => value as ComparisonDocument);
const point = z.tuple([z.number().finite(), z.number().finite()]);
const pdfPage = z.object({ pageNumber: z.number().int().min(1).max(500), viewBox: z.array(z.number().finite()).max(4), rotation: z.number().finite(), userUnit: z.number().finite().positive().optional(),
  text: z.string().max(8_000_000), spans: z.array(z.object({ start: z.number().int().min(0), end: z.number().int().min(0), text: z.string().max(8_000_000), fontName: z.string().max(1000), direction: z.string().max(100),
    quad: z.tuple([point, point, point, point]).nullable(), precision: z.enum(['text-run-font-metrics', 'estimated-text-run', 'unavailable']) }).strict()).max(100_000),
  status: z.enum(['text-readable', 'no-readable-text', 'read-failed']), unanchoredRuns: z.number().int().min(0), readingFlow: readingFlow.optional() }).strict()
  .transform((value): ExtractedPdfPage => ({ ...value, spans: value.spans.map(span => ({ ...span, quad: span.quad ? [
    [span.quad[0][0], span.quad[0][1]], [span.quad[1][0], span.quad[1][1]], [span.quad[2][0], span.quad[2][1]], [span.quad[3][0], span.quad[3][1]],
  ] : null })) }));
const extractionSchema = z.object({ text: z.string().max(8_000_000), pageCount: z.number().int().min(1).max(500).nullable(), wordCount: z.number().int().min(0), characterCount: z.number().int().min(0),
  sourceType: z.enum(['pdf', 'docx', 'text']), chunks: z.array(z.object({ pageNumber: z.number().int().min(1).max(500).nullable(), sectionTitle: z.string().max(1000), chapter: z.string().max(1000), text: z.string().max(8_000_000) }).strict()).max(100_000),
  pdfPages: z.array(pdfPage).max(500).optional(), coverage: z.object({ version: z.literal(PAGE_ANCHOR_VERSION), totalPages: z.number().int().min(0).max(500), textPages: z.number().int().min(0).max(500),
    noReadableTextPages: z.array(z.number().int()).max(500), failedPages: z.array(z.number().int()).max(500), unanchoredRuns: z.number().int().min(0), completeTextLayer: z.boolean(), ocrPerformed: z.literal(false), scope: z.literal('embedded-text-only') }).strict().optional(),
  sourceSha256: digest.optional(), extractionVersion: z.literal('document-text-page-anchor-2').optional() }).strict()
  .transform((value): ExtractedDocumentText => ({ ...value, pageCount: value.pageCount ?? null, chunks: value.chunks.map(chunk => ({ ...chunk, pageNumber: chunk.pageNumber ?? null })) }));
const fileSchema = z.object({ documentId: z.string().min(1).max(200), name: z.string().min(1).max(1000), type: z.string().max(200), lastModified: z.number().finite(), sha256: digest, bytes: z.instanceof(ArrayBuffer) }).strict();
const inputSchema = z.object({ version: z.literal(SOURCE_JOB_VERSION), engineVersion: z.literal(ORIGINALITY_COMPARISON_VERSION), phraseVersion: z.literal(STANDARD_PHRASE_VERSION),
  corpusVersion: z.literal('explicitly-supplied-sources-1'), manuscriptText: z.string().min(1).max(8_000_000), manuscript: docSchema, sources: z.array(docSchema).min(1).max(8),
  options: z.object({ minimumMatchWords: z.number().int().min(8).max(50), excludeStandardPhrases: z.boolean(), policy: comparisonPolicySchema.optional(), nearMatchVersion: z.literal(NEAR_MATCH_VERSION).optional(), pdfFlowVersion: z.literal(PDF_FLOW_VERSION).optional() }).strict(),
  extracted: extractionSchema.nullable(), originals: z.array(fileSchema).max(9) }).strict();
export type SourceJobInput = z.infer<typeof inputSchema>;
export type SourceJobOriginal = z.infer<typeof fileSchema>;
const state = z.enum(['queued', 'running', 'completed', 'partial', 'failed', 'cancelled']);
const reportSchema = z.custom<SuppliedSourceReport>(value => {
  if (!value || typeof value !== 'object') return false;
  const report = value as SuppliedSourceReport;
  return report.version === ORIGINALITY_COMPARISON_VERSION && report.phraseVersion === STANDARD_PHRASE_VERSION && report.scope === 'supplied-sources-only'
    && Array.isArray(report.matches) && report.matches.length <= 10_000 && Array.isArray(report.sources) && report.sources.length <= 8 && Array.isArray(report.exclusions)
    && [report.totalWords, report.excludedWords, report.eligibleWords, report.matchedWords].every(value => Number.isInteger(value) && value >= 0 && value <= 500_000)
    && (report.similarityPercent === null || Number.isFinite(report.similarityPercent))
    && (report.scoring === undefined || comparisonScoringSchema.safeParse(report.scoring).success)
    && (report.matching === undefined || nearMatchingSchema.safeParse(report.matching).success)
    && (report.pdfFlowVersion === undefined || report.pdfFlowVersion === PDF_FLOW_VERSION);
});
const rowSchema = z.object({ ownerId: owner, id: digest, version: z.literal(SOURCE_JOB_VERSION), input: inputSchema, createdAt: z.string().datetime(), updatedAt: z.string().datetime(),
  state, revision: z.number().int().min(0).max(1000), attempt: z.string().uuid().nullable(), leaseUntil: z.number().finite().nullable(), report: reportSchema.nullable(), error: z.string().max(1000).nullable(),
  transitions: z.array(z.object({ revision: z.number().int().min(0), state, attempt: z.string().uuid().nullable(), at: z.string().datetime() }).strict()).min(1).max(1001),
  bytes: z.number().int().positive(), integrity: digest }).strict();
export type SourceComparisonJob = z.infer<typeof rowSchema>;
export type SourceJobHeader = Pick<SourceComparisonJob, 'id' | 'ownerId' | 'state' | 'revision' | 'createdAt' | 'updatedAt' | 'leaseUntil'> & { fileName: string };
const headerSchema = rowSchema.pick({ ownerId: true, id: true, state: true, revision: true, createdAt: true, updatedAt: true, leaseUntil: true, bytes: true, integrity: true })
  .extend({ fileName: z.string().min(1).max(1000) }).strict();
const indexHeader = (row: SourceComparisonJob) => ({ ownerId: row.ownerId, id: row.id, state: row.state, revision: row.revision, createdAt: row.createdAt, updatedAt: row.updatedAt,
  leaseUntil: row.leaseUntil, bytes: row.bytes, integrity: row.integrity, fileName: row.input.manuscript.name });
export class SourceJobConflict extends Error { constructor(message = 'This comparison changed in another tab. Reopen the retained job; nothing was overwritten.') { super(message); this.name = 'SourceJobConflict'; } }
const inputManifest = (input: SourceJobInput) => ({ ...input, originals: input.originals.map(({ bytes, ...item }) => ({ ...item, byteLength: bytes.byteLength })) });
const payload = ({ integrity: _, ...row }: SourceComparisonJob) => ({ ...row, input: inputManifest(row.input) });
const binaryHash = async (bytes: ArrayBuffer) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), byte => byte.toString(16).padStart(2, '0')).join('');

export async function sourceJobOriginal(documentId: string, file: File): Promise<SourceJobOriginal> {
  if (file.size > SOURCE_JOB_LIMITS.fileBytes) throw new Error('This file exceeds the 25 MB retained-file limit. No file was shortened.');
  const bytes = await file.arrayBuffer();
  return { documentId, name: file.name, type: file.type, lastModified: file.lastModified, bytes, sha256: await binaryHash(bytes) };
}
async function validateInput(raw: SourceJobInput) {
  const input = inputSchema.parse(raw), documents = [input.manuscript, ...input.sources];
  documents.forEach(validateComparisonFlow);
  if (new Set(documents.map(item => item.id)).size !== documents.length || new Set(input.originals.map(item => item.documentId)).size !== input.originals.length) throw new Error('Comparison document identities are duplicated.');
  if (documents.reduce((sum, item) => sum + item.segments.reduce((n, segment) => n + segment.text.length, 0), 0) > 8_000_000) throw new Error('The retained comparison exceeds the eight-million-character limit.');
  if (input.extracted && (input.extracted.text !== input.manuscriptText || wire(comparisonDocument(input.manuscript.id, input.manuscript.name, input.manuscriptText, input.extracted)) !== wire(input.manuscript))) throw new Error('The captured extraction does not match this manuscript revision.');
  if (!input.extracted && wire(comparisonDocument(input.manuscript.id, input.manuscript.name, input.manuscriptText)) !== wire(input.manuscript)) throw new Error('Pasted manuscript text does not match its retained comparison input.');
  if (input.extracted?.pdfPages && wire(pdfTextCoverage(input.extracted.pdfPages)) !== wire(input.extracted.coverage)) throw new Error('Retained PDF coverage differs from its pages.');
  for (const page of input.extracted?.pdfPages ?? []) if (page.readingFlow && wire(page.readingFlow) !== wire(inspectPdfReadingFlow(page))) throw new Error('Retained PDF flow boundaries differ from its captured text geometry.');
  for (const original of input.originals) {
    const document = documents.find(item => item.id === original.documentId);
    if (!document || original.bytes.byteLength > SOURCE_JOB_LIMITS.fileBytes || original.sha256 !== document.sourceSha256 || await binaryHash(original.bytes) !== original.sha256) throw new Error('A retained original file differs from its exact comparison revision.');
  }
  const bytes = new TextEncoder().encode(wire(inputManifest(input))).byteLength + input.originals.reduce((sum, item) => sum + item.bytes.byteLength, 0);
  if (bytes > SOURCE_JOB_LIMITS.inputBytes) throw new Error('These originals and page anchors exceed this device job’s 96 MB input limit. Nothing was truncated or deleted.');
  return { input, bytes, id: await hash(wire(inputManifest(input))) };
}

/** Device-only retained jobs. No cloud transport, authorization assertion, external indexing or deletion API. */
export function createSourceComparisonJobs(factory: IDBFactory | undefined = globalThis.indexedDB, now: () => number = Date.now) {
  const open = () => new Promise<IDBDatabase>((resolve, reject) => {
    if (!factory) { reject(new Error('Retained comparison storage is unavailable. Run a tab-only comparison or download your inputs.')); return; }
    const request = factory.open(DATABASE, 2); let blocked = false;
    request.onupgradeneeded = () => {
      if (blocked) { request.transaction!.abort(); return; }
      const db = request.result, tx = request.transaction!;
      if (!db.objectStoreNames.contains(STORE)) { const store = db.createObjectStore(STORE, { keyPath: ['ownerId', 'id'] }); store.createIndex('owner', 'ownerId'); }
      const headers = db.createObjectStore(HEADERS, { keyPath: ['ownerId', 'id'] }); headers.createIndex('owner', 'ownerId');
      const cursor = tx.objectStore(STORE).openCursor();
      cursor.onsuccess = () => { if (!cursor.result) return; try { headers.add(headerSchema.parse(indexHeader(cursor.result.value))); cursor.result.continue(); } catch { tx.abort(); } };
    };
    request.onerror = () => reject(new Error('Retained comparisons could not open. Existing work was not changed.'));
    request.onblocked = () => { blocked = true; reject(new Error('Close older comparison tabs and retry.')); };
    request.onsuccess = () => { const db = request.result; if (blocked) { db.close(); return; } db.onversionchange = () => db.close(); resolve(db); };
  });
  async function read(ownerId: string, id: string) {
    const db = await open();
    return new Promise<unknown>((resolve, reject) => { const tx = db.transaction(STORE, 'readonly'), request = tx.objectStore(STORE).get([ownerId, id]);
      tx.oncomplete = () => { db.close(); resolve(request.result); }; tx.onabort = tx.onerror = () => { db.close(); reject(new Error('Retained comparison could not be read.')); }; });
  }
  async function verify(ownerId: string, id: string, raw: unknown): Promise<SourceComparisonJob | null> {
    if (raw === undefined) return null;
    const row = rowSchema.parse(raw), checked = await validateInput(row.input);
    if (row.ownerId !== ownerId || row.id !== id || checked.id !== id || await hash(wire(payload(row))) !== row.integrity) throw new Error('Retained comparison identity or integrity failed. Nothing was restored.');
    const terminalResult = row.state === 'completed' || row.state === 'partial';
    if (terminalResult !== !!row.report || (row.state === 'running') !== (row.attempt !== null && row.leaseUntil !== null)
      || row.transitions.length !== row.revision + 1 || row.transitions.some((event, index) => event.revision !== index)
      || row.transitions.at(-1)?.state !== row.state) throw new Error('Retained comparison state is incomplete. No final result was restored.');
    if (row.report) {
      const sources = row.report.sources.map(({ sourceNumber: _, matchedWords: __, ...source }) => source);
      if (wire(row.report.manuscript) !== wire(row.input.manuscript) || wire(sources) !== wire(row.input.sources)
        || row.report.minimumMatchWords !== row.input.options.minimumMatchWords || row.report.excludeStandardPhrases !== row.input.options.excludeStandardPhrases
        || wire(row.report.scoring?.policy ?? null) !== wire(row.input.options.policy ?? null)
        || row.report.matching?.version !== row.input.options.nearMatchVersion
        || row.report.pdfFlowVersion !== (row.input.options.pdfFlowVersion ?? ([row.input.manuscript, ...row.input.sources].some(document => document.pdfFlow) ? PDF_FLOW_VERSION : undefined))
        || (row.report.matching && row.report.matching.minimumUnchangedWords !== Math.max(16, row.input.options.minimumMatchWords))
        || (row.report.scoring && row.report.scoring.version !== row.report.scoring.policy.version)
        || (row.state === 'completed') !== row.report.complete) throw new Error('The saved result belongs to a different input or settings.');
    }
    return row;
  }
  async function write(row: SourceComparisonJob, previous: SourceComparisonJob | null) {
    row.integrity = await hash(wire(payload(row)));
    const db = await open();
    return new Promise<SourceComparisonJob>((resolve, reject) => {
      const tx = db.transaction([STORE, HEADERS], 'readwrite'), store = tx.objectStore(STORE), headers = tx.objectStore(HEADERS); let reason: Error = new Error('Comparison state was not saved. Earlier retained work is unchanged.');
      const request = store.get([row.ownerId, row.id]);
      request.onsuccess = () => {
        if ((request.result?.integrity ?? null) !== (previous?.integrity ?? null)) { reason = new SourceJobConflict(); tx.abort(); return; }
        const currentHeader = headers.get([row.ownerId, row.id]);
        currentHeader.onsuccess = () => {
          try {
            const existingHeader = currentHeader.result === undefined ? null : headerSchema.parse(currentHeader.result);
            if (wire(existingHeader) !== wire(previous ? indexHeader(previous) : null)) throw new Error('Summary mismatch');
          } catch { reason = new SourceJobConflict('Comparison history summary differs from its saved record. Nothing was overwritten.'); tx.abort(); return; }
          const all = headers.index('owner').getAll(row.ownerId, SOURCE_JOB_LIMITS.jobsPerAccount + 1);
          all.onsuccess = () => { try {
            const jobs = all.result.map(value => headerSchema.parse(value));
            if ((!previous && jobs.length >= SOURCE_JOB_LIMITS.jobsPerAccount) || jobs.reduce((sum, item) => sum + item.bytes, 0) - (previous?.bytes ?? 0) + row.bytes > SOURCE_JOB_LIMITS.accountBytes) {
              reason = new Error('Device comparison capacity reached. Existing jobs were not deleted. Use a tab-only comparison or another device.'); tx.abort(); return;
            }
            store.put(row); headers.put(indexHeader(row));
          } catch { tx.abort(); } };
        };
      };
      tx.oncomplete = () => { db.close(); resolve(structuredClone(row)); }; tx.onabort = tx.onerror = () => { db.close(); reject(reason); };
    });
  }
  const get = async (ownerId: string, id: string) => { owner.parse(ownerId); digest.parse(id); return verify(ownerId, id, await read(ownerId, id)); };
  async function transition(ownerId: string, id: string, revision: number, next: (row: SourceComparisonJob) => void | Promise<void>) {
    const prior = await get(ownerId, id); if (!prior || prior.revision !== revision) throw new SourceJobConflict();
    if (prior.revision >= 1000) throw new Error('This retained comparison reached its transition limit. Earlier history remains intact.');
    const row = structuredClone(prior); await next(row); row.revision++; row.updatedAt = new Date(now()).toISOString();
    row.transitions.push({ revision: row.revision, state: row.state, attempt: row.attempt, at: row.updatedAt });
    return write(row, prior);
  }
  return {
    get,
    async list(ownerId: string): Promise<SourceJobHeader[]> {
      owner.parse(ownerId); const db = await open();
      const rows = await new Promise<unknown[]>((resolve, reject) => { const tx = db.transaction(HEADERS, 'readonly'), request = tx.objectStore(HEADERS).index('owner').getAll(ownerId, SOURCE_JOB_LIMITS.jobsPerAccount + 1);
        tx.oncomplete = () => { db.close(); resolve(request.result); }; tx.onabort = tx.onerror = () => { db.close(); reject(new Error('Comparison history list is unavailable.')); }; });
      if (rows.length > SOURCE_JOB_LIMITS.jobsPerAccount) throw new Error('Retained comparison capacity is inconsistent. Nothing was deleted.');
      return rows.map(value => headerSchema.parse(value)).map(({ bytes: _, integrity: __, ...header }) => header)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    async create(ownerId: string, raw: SourceJobInput) {
      owner.parse(ownerId); const checked = await validateInput(raw), previous = await get(ownerId, checked.id); if (previous) return previous;
      const at = new Date(now()).toISOString();
      const row: SourceComparisonJob = { ownerId, id: checked.id, version: SOURCE_JOB_VERSION, input: checked.input, createdAt: at, updatedAt: at, state: 'queued', revision: 0, attempt: null, leaseUntil: null,
        report: null, error: null, transitions: [{ revision: 0, state: 'queued', attempt: null, at }], bytes: checked.bytes, integrity: '0'.repeat(64) };
      return write(row, null);
    },
    claim(ownerId: string, id: string, revision: number) {
      return transition(ownerId, id, revision, row => {
        if (row.report) throw new SourceJobConflict('This comparison already has a retained result. Reopen it without another comparison.');
        if (row.state === 'running' && row.leaseUntil! > now()) throw new SourceJobConflict('This comparison may still be running in another tab. Wait until its two-minute recovery window expires, then reopen it.');
        row.state = 'running'; row.attempt = crypto.randomUUID(); row.leaseUntil = now() + SOURCE_JOB_LIMITS.leaseMs; row.error = null;
      });
    },
    finish(ownerId: string, id: string, revision: number, attempt: string, report: SuppliedSourceReport) {
      return transition(ownerId, id, revision, row => {
        if (row.state !== 'running' || row.attempt !== attempt) throw new SourceJobConflict();
        const verified = compareSuppliedSources(row.input.manuscript, row.input.sources, row.input.options);
        if (wire(report) !== wire(verified)) throw new Error('The comparison result differs from its exact retained inputs. No result was saved.');
        row.report = structuredClone(report); row.state = report.complete ? 'completed' : 'partial'; row.attempt = null; row.leaseUntil = null;
        row.bytes += new TextEncoder().encode(wire(report)).byteLength;
      });
    },
    stop(ownerId: string, id: string, revision: number, attempt: string, status: 'failed' | 'cancelled', message: string) {
      return transition(ownerId, id, revision, row => {
        if (row.state !== 'running' || row.attempt !== attempt || !['failed', 'cancelled'].includes(status)) throw new SourceJobConflict();
        row.state = status; row.attempt = null; row.leaseUntil = null; row.error = message.slice(0, 1000);
      });
    },
  };
}
