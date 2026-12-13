import { z } from 'zod';
import { createSourceComparisonJobs, type SourceComparisonJob } from './sourceComparisonJobs';
import type { SuppliedSourceReport } from './originalityComparison';
import { originalityReportIdentity } from './originalityComparison';
import { verifyReviewRendering, REVIEW_RENDERING_VERSION, type ReviewRenderingContext } from './originalityReviewRendering';
import { ORIGINALITY_EXPORT_DESIGN_VERSIONS } from './originalityExportVersion';
import { MATCH_EVIDENCE_VERSION } from './originalityMatchEvidence';
import { createFormalReportId } from './pdfReportTheme';
import { cloudArchiveHash as hash, cloudArchiveWireText as wire } from './researchWorkspace/wireIntegrity';

const DATABASE = 'uhpab-supplied-source-exports', STORE = 'exports', HEADERS = 'exportHeaders';
export const SOURCE_EXPORT_LIMITS = { fileBytes: 25_000_000, copiesPerJob: 3, copiesPerAccount: 20, accountBytes: 150_000_000 } as const;
const digest = z.string().regex(/^[a-f0-9]{64}$/), owner = z.union([z.string().uuid(), z.string().regex(/^demo:[1-5]$/)]);
const designVersionSchema = z.enum(ORIGINALITY_EXPORT_DESIGN_VERSIONS);
const manifestSchema = z.object({ version: z.literal('original-page-annotations-1'), designVersion: designVersionSchema, contextEvidenceVersion: z.literal(MATCH_EVIDENCE_VERSION).optional(), originalSha256: digest.nullable(),
  comparedPdfSha256: digest, renderingVersion: z.literal(REVIEW_RENDERING_VERSION).nullable(), originalPages: z.number().int().min(1).max(500), evidencePages: z.number().int().min(1).max(1500),
  totalPages: z.number().int().min(2).max(2000), approximateMarks: z.number().int().min(0), unplacedMarks: z.number().int().min(0), omittedBadges: z.number().int().min(0), reportId: z.string().min(1).max(100) }).strict();
export type RetainedExportManifest = z.infer<typeof manifestSchema>;
const renderingSchema = z.object({ version: z.literal(REVIEW_RENDERING_VERSION), originalName: z.string().max(1000), originalSourceSha256: digest.nullable(), originalTextSha256: digest,
  originalScope: z.enum(['extracted-word-text', 'supplied-text']) }).strict().transform(value => value as ReviewRenderingContext);
const reportSchema = z.custom<SuppliedSourceReport>(value => !!value && typeof value === 'object' && Array.isArray((value as SuppliedSourceReport).manuscript?.segments));
const recordSchema = z.object({ ownerId: owner, jobId: digest, designVersion: designVersionSchema, exportHash: digest, reportHash: digest,
  createdAt: z.string().datetime(), fileName: z.string().min(1).max(1000).regex(/^[^\\/]+\.pdf$/i).refine(value => Array.from(value).every(char => char.charCodeAt(0) >= 32 && char.charCodeAt(0) !== 127)), bytes: z.instanceof(ArrayBuffer), manifest: manifestSchema,
  reviewReport: reportSchema.nullable(), rendering: renderingSchema.nullable(), integrity: digest }).strict();
export type RetainedSourceExport = z.infer<typeof recordSchema>;
export type SourceExportInput = { bytes: ArrayBuffer; fileName: string; manifest: RetainedExportManifest; reviewReport?: SuppliedSourceReport; rendering?: ReviewRenderingContext };
export type SourceExportRecovery = { prepared: { url: string; fileName: string } | null; save?(input: SourceExportInput): Promise<void> };
const headerSchema = recordSchema.pick({ ownerId: true, jobId: true, exportHash: true, reportHash: true, createdAt: true, fileName: true, integrity: true })
  .extend({ designVersion: z.string().min(1).max(200), bytes: z.number().int().positive().max(SOURCE_EXPORT_LIMITS.fileBytes) }).strict();
const indexHeader = (row: RetainedSourceExport) => ({ ownerId: row.ownerId, jobId: row.jobId, designVersion: row.designVersion, exportHash: row.exportHash, reportHash: row.reportHash,
  createdAt: row.createdAt, fileName: row.fileName, bytes: row.bytes.byteLength, integrity: row.integrity });
const payload = ({ bytes, integrity: _, ...value }: RetainedSourceExport) => ({ ...value, byteLength: bytes.byteLength });
const binaryHash = async (bytes: ArrayBuffer) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), byte => byte.toString(16).padStart(2, '0')).join('');
async function checkBinding(job: SourceComparisonJob, row: RetainedSourceExport) {
  if (!job.report || !['completed', 'partial'].includes(job.state) || row.reportHash !== await hash(wire(job.report))) throw new Error('This prepared PDF does not belong to a finished retained comparison.');
  const { manifest } = row, base = job.report;
  if (row.designVersion !== manifest.designVersion) throw new Error('The prepared PDF layout differs from its retained version.');
  if (manifest.originalSha256 !== base.manuscript.sourceSha256 || manifest.totalPages !== manifest.originalPages + manifest.evidencePages) throw new Error('The prepared PDF revision or page accounting differs.');
  let actual = base;
  if (base.manuscript.textScope === 'embedded-pdf-text') {
    if (row.rendering || row.reviewReport || manifest.renderingVersion !== null || manifest.comparedPdfSha256 !== base.manuscript.sourceSha256
      || manifest.originalPages !== job.input.extracted?.pageCount) throw new Error('The prepared original-page PDF does not match its retained manuscript.');
  } else {
    if (!row.reviewReport || !row.rendering || manifest.renderingVersion !== REVIEW_RENDERING_VERSION) throw new Error('The text review rendering needs its verified provenance.');
    const verified = await verifyReviewRendering(base, row.reviewReport);
    if (wire(verified) !== wire(row.rendering) || row.reviewReport.manuscript.sourceSha256 !== manifest.comparedPdfSha256
      || row.reviewReport.manuscript.segments.length !== manifest.originalPages || wire(base.sources) !== wire(row.reviewReport.sources)) throw new Error('The prepared text review differs from its supplied-source comparison.');
    actual = row.reviewReport;
  }
  const expectedId = createFormalReportId(originalityReportIdentity(actual), 'SRC');
  if (manifest.reportId !== expectedId) throw new Error('The prepared PDF report identifier differs from the exact comparison settings.');
  if (!row.bytes.byteLength || row.bytes.byteLength > SOURCE_EXPORT_LIMITS.fileBytes || await binaryHash(row.bytes) !== row.exportHash) throw new Error('The prepared PDF file is incomplete, changed or larger than 25 MB.');
  const { PDFDocument } = await import('pdf-lib');
  const pdf = await PDFDocument.load(row.bytes, { updateMetadata: false, throwOnInvalidObject: true });
  if (pdf.getPageCount() !== manifest.totalPages) throw new Error('The prepared PDF page count does not match its saved export details.');
}

/** Exact device-only PDF copies, retained by explicit comparison consent. No overwrite, eviction, cloud transport or deletion. */
export function createSourceComparisonExports(factory: IDBFactory | undefined = globalThis.indexedDB, now: () => number = Date.now) {
  const jobs = createSourceComparisonJobs(factory);
  const open = () => new Promise<IDBDatabase>((resolve, reject) => {
    if (!factory) { reject(new Error('Prepared-export storage is unavailable. Download the ready PDF from this tab.')); return; }
    const request = factory.open(DATABASE, 2); let blocked = false;
    request.onupgradeneeded = () => {
      if (blocked) { request.transaction!.abort(); return; }
      const db = request.result, tx = request.transaction!;
      if (!db.objectStoreNames.contains(STORE)) { const store = db.createObjectStore(STORE, { keyPath: ['ownerId', 'jobId', 'designVersion', 'exportHash'] }); store.createIndex('owner', 'ownerId'); store.createIndex('job', ['ownerId', 'jobId', 'designVersion']); }
      const headers = db.createObjectStore(HEADERS, { keyPath: ['ownerId', 'jobId', 'designVersion', 'exportHash'] }); headers.createIndex('owner', 'ownerId'); headers.createIndex('job', ['ownerId', 'jobId', 'designVersion']);
      const cursor = tx.objectStore(STORE).openCursor();
      cursor.onsuccess = () => { if (!cursor.result) return; try { headers.add(headerSchema.parse(indexHeader(cursor.result.value))); cursor.result.continue(); } catch { tx.abort(); } };
    };
    request.onerror = () => reject(new Error('Prepared PDF history could not open. Earlier PDFs were not changed.'));
    request.onblocked = () => { blocked = true; reject(new Error('Close older report tabs and retry.')); };
    request.onsuccess = () => { const db = request.result; if (blocked) { db.close(); return; } db.onversionchange = () => db.close(); resolve(db); };
  });
  async function read(ownerId: string, jobId: string) {
    const db = await open();
    return new Promise<{ header: z.infer<typeof headerSchema>; record: unknown } | null>((resolve, reject) => {
      const tx = db.transaction([STORE, HEADERS], 'readonly');
      let selected: { header: z.infer<typeof headerSchema>; record: unknown } | null = null;
      const headers: z.infer<typeof headerSchema>[] = [];
      let pending = ORIGINALITY_EXPORT_DESIGN_VERSIONS.length;
      for (const version of ORIGINALITY_EXPORT_DESIGN_VERSIONS) {
        const request = tx.objectStore(HEADERS).index('job').getAll([ownerId, jobId, version], SOURCE_EXPORT_LIMITS.copiesPerJob + 1);
        request.onsuccess = () => { try {
          headers.push(...request.result.map(raw => headerSchema.parse(raw)));
          if (headers.length > SOURCE_EXPORT_LIMITS.copiesPerJob) { tx.abort(); return; }
          if (--pending || !headers.length) return;
          headers.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.exportHash.localeCompare(a.exportHash));
          const header = headers[0], file = tx.objectStore(STORE).get([ownerId, jobId, header.designVersion, header.exportHash]);
          file.onsuccess = () => { selected = { header, record: file.result }; };
        } catch { tx.abort(); } };
      }
      tx.oncomplete = () => { db.close(); resolve(selected); }; tx.onabort = tx.onerror = () => { db.close(); reject(new Error('Prepared PDF history summaries could not be read. Earlier PDFs were not changed.')); };
    });
  }
  async function verify(job: SourceComparisonJob, raw: unknown) {
    const row = recordSchema.parse(raw);
    if (row.ownerId !== job.ownerId || row.jobId !== job.id || await hash(wire(payload(row))) !== row.integrity) throw new Error('Prepared PDF history identity or integrity failed. Nothing was restored.');
    await checkBinding(job, row); return row;
  }
  return {
    async latest(ownerId: string, jobId: string): Promise<RetainedSourceExport | null> {
      owner.parse(ownerId); digest.parse(jobId);
      const selected = await read(ownerId, jobId); if (!selected) return null;
      const parsed = recordSchema.parse(selected.record);
      if (wire(selected.header) !== wire(indexHeader(parsed))) throw new Error('Prepared PDF summary differs from its saved copy. Nothing was restored.');
      const job = await jobs.get(ownerId, jobId); if (!job?.report) throw new Error('The retained comparison for this PDF is unavailable.');
      return verify(job, parsed);
    },
    async save(ownerId: string, jobId: string, input: SourceExportInput): Promise<RetainedSourceExport> {
      owner.parse(ownerId); digest.parse(jobId);
      if (!(input.bytes instanceof ArrayBuffer) || !input.bytes.byteLength || input.bytes.byteLength > SOURCE_EXPORT_LIMITS.fileBytes) throw new Error('The prepared PDF is empty or exceeds the 25 MB export limit. No earlier PDF was changed.');
      const job = await jobs.get(ownerId, jobId); if (!job) throw new Error('Retain the exact comparison before retaining its prepared report.');
      const row = recordSchema.parse({ ownerId, jobId, designVersion: input.manifest.designVersion, exportHash: await binaryHash(input.bytes), reportHash: await hash(wire(job.report)),
        createdAt: new Date(now()).toISOString(), fileName: input.fileName, bytes: input.bytes, manifest: input.manifest, reviewReport: input.reviewReport ?? null, rendering: input.rendering ?? null, integrity: '0'.repeat(64) });
      await checkBinding(job, row); row.integrity = await hash(wire(payload(row)));
      const db = await open();
      const stored = await new Promise<unknown>((resolve, reject) => {
        const tx = db.transaction([STORE, HEADERS], 'readwrite'), store = tx.objectStore(STORE), headers = tx.objectStore(HEADERS); let result: unknown = row;
        let reason = 'Prepared report was not retained. Download it from this tab; earlier reports are unchanged.';
        const request = store.get([ownerId, jobId, row.designVersion, row.exportHash]);
        request.onsuccess = () => {
          if (request.result) {
            result = request.result;
            const existingHeader = headers.get([ownerId, jobId, row.designVersion, row.exportHash]);
            existingHeader.onsuccess = () => { try {
              if (wire(headerSchema.parse(existingHeader.result)) !== wire(indexHeader(request.result))) throw new Error('Summary mismatch');
            } catch { reason = 'Prepared PDF summary differs from its saved copy. Neither was replaced.'; tx.abort(); } };
            return;
          }
          const all = headers.index('owner').getAll(ownerId, SOURCE_EXPORT_LIMITS.copiesPerAccount + 1);
          all.onsuccess = () => { try {
            const records = all.result.map(raw => headerSchema.parse(raw));
            if (records.length >= SOURCE_EXPORT_LIMITS.copiesPerAccount || records.filter(item => item.jobId === jobId).length >= SOURCE_EXPORT_LIMITS.copiesPerJob
              || records.reduce((sum, item) => sum + item.bytes, 0) + row.bytes.byteLength > SOURCE_EXPORT_LIMITS.accountBytes) {
              reason = 'Prepared-report device capacity reached. Earlier copies were not deleted. Download this report from the current tab.'; tx.abort(); return;
            }
            store.add(row); headers.add(indexHeader(row));
          } catch { tx.abort(); } };
        };
        tx.oncomplete = () => { db.close(); resolve(result); }; tx.onabort = tx.onerror = () => { db.close(); reject(new Error(reason)); };
      });
      return verify(job, stored);
    },
  };
}
