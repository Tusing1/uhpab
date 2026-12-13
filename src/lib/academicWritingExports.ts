import { z } from 'zod';
import { createAcademicWritingHistory, type EditorialHistoryTool } from './academicWritingHistory';
import type { EditorialDecision } from './academicWritingReview';
import { EDITORIAL_EXPORT_VERSION, EDITORIAL_TEXT_EXPORT_VERSION, editorialExportIdentity, editorialPdfSubject, type EditorialPdfFormat } from './academicWritingExportVersion';
import { cloudArchiveHash as hash, cloudArchiveWireText as wire } from './researchWorkspace/wireIntegrity';
import { createFormalReportId } from './pdfReportTheme';

const DATABASE = 'uhpab-editorial-prepared-exports', FILES = 'files', HEADERS = 'headers';
export const EDITORIAL_EXPORT_LIMITS = { fileBytes: 25_000_000, perReview: 6, perAccount: 20, accountBytes: 150_000_000 } as const;
const digest = z.string().regex(/^[a-f0-9]{64}$/), owner = z.union([z.string().uuid(), z.string().regex(/^demo:[1-5]$/)]);
const scope = z.object({ ownerId: owner, tool: z.enum(['humanizer', 'content-improvement']), reviewId: digest }).strict();
const manifestSchema = z.object({ version: z.enum([EDITORIAL_EXPORT_VERSION, EDITORIAL_TEXT_EXPORT_VERSION]), reviewId: digest, decisionsHash: digest, count: z.number().int().min(0).max(20_000),
  fileNameHash: digest, pages: z.number().int().min(1).max(1000), reportId: z.string().min(1).max(100) }).strict();
const headerSchema = scope.extend({ decisionsHash: digest, exportHash: digest, createdAt: z.string().datetime(), fileName: z.string().min(1).max(1000)
  .regex(/^[^\\/]+\.pdf$/i).refine(value => Array.from(value).every(char => char.charCodeAt(0) >= 32 && char.charCodeAt(0) !== 127)),
  size: z.number().int().positive().max(EDITORIAL_EXPORT_LIMITS.fileBytes), manifest: manifestSchema, integrity: digest }).strict();
const recordSchema = headerSchema.extend({ bytes: z.instanceof(ArrayBuffer) }).strict();
export type RetainedEditorialPdf = z.infer<typeof recordSchema>;
export type EditorialExportInput = { bytes: ArrayBuffer; fileName: string; manifest: z.infer<typeof manifestSchema> };
const indexHeader = ({ bytes: _, ...row }: RetainedEditorialPdf) => row;
const payload = ({ integrity: _, bytes: __, ...row }: RetainedEditorialPdf) => row;
const key = (row: z.infer<typeof headerSchema>) => [row.ownerId, row.tool, row.reviewId, row.decisionsHash, row.exportHash];
const binaryHash = async (bytes: ArrayBuffer) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), byte => byte.toString(16).padStart(2, '0')).join('');

/** Explicit device retention only. Old copies append; no eviction, deletion or cloud transport. */
export function createAcademicWritingExports(factory: IDBFactory | undefined = globalThis.indexedDB, now: () => number = Date.now) {
  const history = createAcademicWritingHistory(factory);
  const open = () => new Promise<IDBDatabase>((resolve, reject) => {
    if (!factory) { reject(new Error('Prepared report storage is unavailable. Download this PDF from the current tab.')); return; }
    const request = factory.open(DATABASE, 1); let blocked = false;
    request.onupgradeneeded = () => {
      if (blocked) { request.transaction!.abort(); return; }
      const db = request.result;
      db.createObjectStore(FILES, { keyPath: ['ownerId', 'tool', 'reviewId', 'decisionsHash', 'exportHash'] });
      const headers = db.createObjectStore(HEADERS, { keyPath: ['ownerId', 'tool', 'reviewId', 'decisionsHash', 'exportHash'] });
      headers.createIndex('owner', 'ownerId'); headers.createIndex('snapshot', ['ownerId', 'tool', 'reviewId', 'decisionsHash']);
    };
    request.onerror = () => reject(new Error('Prepared report history could not open. Earlier copies were not changed.'));
    request.onblocked = () => { blocked = true; reject(new Error('Close older writing-report tabs and retry.')); };
    request.onsuccess = () => { const db = request.result; if (blocked) { db.close(); return; } db.onversionchange = () => db.close(); resolve(db); };
  });
  async function binding(ownerId: string, tool: EditorialHistoryTool, reviewId: string, decisions: EditorialDecision[], format: EditorialPdfFormat = 'review') {
    scope.parse({ ownerId, tool, reviewId });
    const saved = await history.get(ownerId, tool, reviewId);
    if (!saved || decisions.length > saved.count || wire(saved.decisions.slice(0, decisions.length)) !== wire(decisions))
      throw new Error('Save this exact review and its decisions before retaining its PDF. Earlier history was not changed.');
    return { identity: await editorialExportIdentity(reviewId, decisions, saved.fileName, format), reportId: createFormalReportId(reviewId + JSON.stringify(decisions), format === 'accepted-text' ? 'TEXT' : 'EDIT') };
  }
  async function verify(raw: unknown, expected: Awaited<ReturnType<typeof binding>>) {
    const row = recordSchema.parse(raw), { pages: _, reportId, ...identity } = row.manifest;
    if (row.manifest.reviewId !== row.reviewId || row.decisionsHash !== identity.decisionsHash || wire(identity) !== wire(expected.identity) || reportId !== expected.reportId
      || row.bytes.byteLength !== row.size || await binaryHash(row.bytes) !== row.exportHash || await hash(wire(payload(row))) !== row.integrity)
      throw new Error('The prepared report differs from its saved review or file. Nothing was restored.');
    const { PDFDocument } = await import('pdf-lib');
    const pdf = await PDFDocument.load(row.bytes, { updateMetadata: false, throwOnInvalidObject: true });
    if (pdf.getPageCount() !== row.manifest.pages || pdf.getSubject() !== editorialPdfSubject(identity)) throw new Error('The PDF provenance or page count differs from its retained details.');
    return row;
  }
  return {
    async latest(ownerId: string, tool: EditorialHistoryTool, reviewId: string, decisions: EditorialDecision[], format: EditorialPdfFormat = 'review'): Promise<RetainedEditorialPdf | null> {
      if (format !== 'review' && format !== 'accepted-text') throw new Error('Unsupported writing PDF format. Nothing was restored.');
      scope.parse({ ownerId, tool, reviewId });
      const decisionsHash = await hash(wire(decisions)), db = await open();
      const selected = await new Promise<{ header: z.infer<typeof headerSchema>; file: unknown } | null>((resolve, reject) => {
        const tx = db.transaction([FILES, HEADERS], 'readonly'), request = tx.objectStore(HEADERS).index('snapshot').getAll([ownerId, tool, reviewId, decisionsHash], EDITORIAL_EXPORT_LIMITS.perReview + 1);
        let result: { header: z.infer<typeof headerSchema>; file: unknown } | null = null;
        request.onsuccess = () => { try {
          if (request.result.length > EDITORIAL_EXPORT_LIMITS.perReview) { tx.abort(); return; }
          const version = format === 'accepted-text' ? EDITORIAL_TEXT_EXPORT_VERSION : EDITORIAL_EXPORT_VERSION;
          const rows = request.result.map(raw => headerSchema.parse(raw)).filter(row => row.manifest.version === version).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.exportHash.localeCompare(a.exportHash));
          if (!rows.length) return;
          const header = rows[0], file = tx.objectStore(FILES).get(key(header)); file.onsuccess = () => { result = { header, file: file.result }; };
        } catch { tx.abort(); } };
        tx.oncomplete = () => { db.close(); resolve(result); };
        tx.onabort = tx.onerror = () => { db.close(); reject(new Error('Prepared report summaries could not be read. Earlier reports were not changed.')); };
      });
      if (!selected) return null;
      const row = recordSchema.parse(selected.file);
      if (row.ownerId !== ownerId || row.tool !== tool || row.reviewId !== reviewId || row.decisionsHash !== decisionsHash || wire(indexHeader(row)) !== wire(selected.header)) throw new Error('Prepared report identity or summary differs. Nothing was restored.');
      return verify(row, await binding(ownerId, tool, reviewId, decisions, format));
    },
    async save(ownerId: string, tool: EditorialHistoryTool, reviewId: string, decisions: EditorialDecision[], input: EditorialExportInput): Promise<RetainedEditorialPdf> {
      const parsedScope = scope.parse({ ownerId, tool, reviewId });
      if (!(input.bytes instanceof ArrayBuffer) || !input.bytes.byteLength || input.bytes.byteLength > EDITORIAL_EXPORT_LIMITS.fileBytes) throw new Error('The prepared PDF is empty or exceeds 25 MB. Earlier reports were not changed.');
      const format = manifestSchema.parse(input.manifest).version === EDITORIAL_TEXT_EXPORT_VERSION ? 'accepted-text' : 'review';
      const expected = await binding(ownerId, tool, reviewId, decisions, format);
      const row = recordSchema.parse({ ...parsedScope, decisionsHash: expected.identity.decisionsHash, exportHash: await binaryHash(input.bytes), createdAt: new Date(now()).toISOString(),
        fileName: input.fileName, size: input.bytes.byteLength, manifest: input.manifest, bytes: input.bytes, integrity: '0'.repeat(64) });
      row.integrity = await hash(wire(payload(row))); await verify(row, expected);
      const db = await open();
      const stored = await new Promise<unknown>((resolve, reject) => {
        const tx = db.transaction([FILES, HEADERS], 'readwrite'), files = tx.objectStore(FILES), headers = tx.objectStore(HEADERS), request = files.get(key(row)); let result: unknown = row;
        let reason = 'Prepared report was not retained. Download it from this tab; earlier copies are unchanged.';
        request.onsuccess = () => {
          if (request.result) {
            result = request.result; const existing = headers.get(key(row));
            existing.onsuccess = () => { try { if (wire(headerSchema.parse(existing.result)) !== wire(indexHeader(recordSchema.parse(result)))) throw new Error('Summary mismatch'); } catch { tx.abort(); } }; return;
          }
          const all = headers.index('owner').getAll(ownerId, EDITORIAL_EXPORT_LIMITS.perAccount + 1);
          all.onsuccess = () => { try {
            const rows = all.result.map(raw => headerSchema.parse(raw));
            if (rows.length >= EDITORIAL_EXPORT_LIMITS.perAccount || rows.filter(item => item.tool === tool && item.reviewId === reviewId).length >= EDITORIAL_EXPORT_LIMITS.perReview
              || rows.reduce((sum, item) => sum + item.size, 0) + row.size > EDITORIAL_EXPORT_LIMITS.accountBytes) {
              reason = 'Prepared-report device capacity reached. Earlier copies were not deleted. Download this report from the current tab.'; tx.abort(); return;
            }
            files.add(row); headers.add(indexHeader(row));
          } catch { tx.abort(); } };
        };
        tx.oncomplete = () => { db.close(); resolve(result); };
        tx.onabort = tx.onerror = () => { db.close(); reject(new Error(reason)); };
      });
      return verify(stored, expected);
    },
  };
}
