import { z } from 'zod';
import { regionalDiplomaPack } from './curriculumPacks';
import { snapshotLegacyProject } from './legacySnapshot';
import { verifyArchivedProjectRevision, type ArchivedProjectRevision, type SavedProjectReader } from './revisionArchive';
import { sectionFromArchivedInput, savedSectionReferenceSchema } from './sectionHandoff';
import { SECTION_REVIEW_ENGINE, verifySavedSectionReview } from './sectionReview';
import { WHOLE_PROJECT_REVIEW_ENGINE, verifyWholeProjectReceipt } from './wholeProjectReview';
import { SAVED_SOURCE_USE_ENGINE, verifySavedSourceUseReceipt } from './savedSourceUse';
import { assertCloudArchiveAttachmentSupport } from './appendixTransferPlan';
import { cloudArchiveWireText, cloudArchiveHash } from './wireIntegrity';
export { cloudArchiveWireText, cloudArchiveHash } from './wireIntegrity';

// Dormant adapter: no configured client, automatic upload or public UI adoption.
export const CLOUD_REVIEW_ARCHIVE_RPC = 'research_working_archive';
export const CLOUD_REVIEW_LIMITS = { copies: 20, inputBytes: 32_000_000, totalInputBytes: 64_000_000,
  receipts: 100, receiptBytes: 2_000_000, totalReceiptBytes: 12_000_000 } as const;
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const scopeSchema = z.object({ ownerId: z.string().uuid(), projectId: z.string().uuid() }).strict();
type CloudScope = z.infer<typeof scopeSchema>;
const captureRequestSchema = scopeSchema.extend({ inputId: hash, snapshotText: z.string(), originalText: z.string(), expectedUpdatedAt: z.string().datetime({ offset: true }) }).strict();
export type CloudCaptureRequest = z.infer<typeof captureRequestSchema>;
const inputWireSchema = z.object({ schemaVersion: z.literal(1), ownerId: z.string().uuid(), projectId: z.string().uuid(),
  inputId: hash, capturedAt: z.string().datetime({ offset: true }), snapshotText: z.string() }).strict();
const kindSchema = z.enum(['structure', 'wording', 'source-use']);
export type CloudReviewKind = z.infer<typeof kindSchema>;
const keySchema = z.object({ inputId: hash, kind: kindSchema, sectionId: z.string().max(100), componentId: z.string().max(100),
  engineVersion: z.string().min(1).max(200) }).strict();
export type CloudReviewKey = z.infer<typeof keySchema>;
const receiptWireSchema = keySchema.extend({ ownerId: z.string().uuid(), projectId: z.string().uuid(),
  storedAt: z.string().datetime({ offset: true }), receiptText: z.string() }).strict();
const inputHeaderSchema = inputWireSchema.omit({ snapshotText: true });
const receiptHeaderSchema = receiptWireSchema.omit({ receiptText: true });
export type CloudInputHeader = z.infer<typeof inputHeaderSchema>;
export type CloudReceiptHeader = z.infer<typeof receiptHeaderSchema>;
export type CloudArchiveTransport = {
  sessionOwner(): Promise<string | null>;
  rpc(name: typeof CLOUD_REVIEW_ARCHIVE_RPC, args: { p_operation: string; p_args: Record<string, unknown> }): Promise<{ data: unknown; error: unknown }>;
};
function bounded(text: string, limit: number) {
  if (new TextEncoder().encode(text).length > limit) throw new Error('This item exceeds the private cloud trial budget. No earlier item was replaced.');
}
function assertScope(value: { ownerId: string; projectId: string }, scope: CloudScope) {
  if (value.ownerId !== scope.ownerId || value.projectId !== scope.projectId) throw new Error('Cloud history belongs to a different account or project.');
}
async function checkedInput(raw: unknown, scope: CloudScope, inputId: string) {
  const wire = inputWireSchema.parse(raw); assertScope(wire, scope);
  bounded(wire.snapshotText, CLOUD_REVIEW_LIMITS.inputBytes);
  if (wire.inputId !== inputId || await cloudArchiveHash(wire.snapshotText) !== inputId) throw new Error('The cloud saved input differs from the requested input.');
  const snapshot = JSON.parse(wire.snapshotText);
  if (cloudArchiveWireText(snapshot) !== wire.snapshotText) throw new Error('The cloud saved input is not in its original wire format.');
  return verifyArchivedProjectRevision({ schemaVersion: 1, ...scope, inputId, integrityHash: inputId,
    revisionId: snapshot.binding?.revisionId, capturedAt: wire.capturedAt, snapshot }, scope);
}
const engines = { structure: WHOLE_PROJECT_REVIEW_ENGINE, wording: SECTION_REVIEW_ENGINE, 'source-use': SAVED_SOURCE_USE_ENGINE } as const;
function checkedKey(input: unknown) {
  const key = keySchema.parse(input);
  if (key.kind === 'structure') {
    if (key.sectionId || key.componentId) throw new Error('A whole-project check cannot use a section key.');
  } else savedSectionReferenceSchema.parse({ projectId: 'key-validation', inputId: key.inputId, sectionId: key.sectionId, componentId: key.componentId, purpose: 'review' });
  return key;
}
async function checkedReceipt(raw: unknown, key: CloudReviewKey, copy: ArchivedProjectRevision) {
  if (key.inputId !== copy.inputId || key.engineVersion !== engines[key.kind]) throw new Error('This saved check uses another input or checker version. Only history details can be opened.');
  const header = z.object({ engineVersion: z.string(), reference: savedSectionReferenceSchema.optional() }).passthrough().parse(raw);
  if (header.engineVersion !== key.engineVersion) throw new Error('The returned checker version differs.');
  if (key.kind === 'structure') return verifyWholeProjectReceipt(raw, copy);
  if (!header.reference || header.reference.sectionId !== key.sectionId || header.reference.componentId !== key.componentId || header.reference.purpose !== 'review') throw new Error('The receipt belongs to a different section.');
  if (key.kind === 'source-use') return verifySavedSourceUseReceipt(raw, copy);
  const source = sectionFromArchivedInput(header.reference, copy);
  return verifySavedSectionReview(raw, { ...source, status: 'current' });
}

/** Authenticated transport must use an end-user session, never a service-role key. */
export function createCloudReviewArchive(transport: CloudArchiveTransport, readSaved: SavedProjectReader) {
  async function session(scope: CloudScope) {
    if (await transport.sessionOwner() !== scope.ownerId) throw new Error('The signed-in account changed. Reopen cloud history in the owner account.');
  }
  async function request(scope: CloudScope, operation: string, args: Record<string, unknown> = {}) {
    await session(scope);
    let result;
    try { result = await transport.rpc(CLOUD_REVIEW_ARCHIVE_RPC, { p_operation: operation, p_args: { ...args, projectId: scope.projectId } }); }
    catch { throw new Error('Cloud history could not be confirmed. Retry the same input after reconnecting; no local fallback was written.'); }
    await session(scope);
    if (result.error) throw new Error('Cloud history could not be confirmed. Reopen the saved project or retry the same input; no earlier history was replaced.');
    return result.data;
  }
  async function get(scope: CloudScope, inputId: string) {
    scope = scopeSchema.parse(scope); hash.parse(inputId);
    const raw = await request(scope, 'get-input', { inputId });
    const copy = raw == null ? null : await checkedInput(raw, scope, inputId);
    await session(scope); return copy;
  }
  async function prepareCapture(scope: CloudScope, expectedUpdatedAt: string): Promise<CloudCaptureRequest> {
    scope = scopeSchema.parse(scope); z.string().datetime({ offset: true }).parse(expectedUpdatedAt); await session(scope);
    const saved = await readSaved(scope);
    if (!saved || saved.id !== scope.projectId || saved.userId !== scope.ownerId || saved.updatedAt !== expectedUpdatedAt) throw new Error('The saved project changed or is unavailable. Reload it before keeping a cloud input.');
    assertCloudArchiveAttachmentSupport(saved.chapters);
    const snapshot = await snapshotLegacyProject(saved, scope.ownerId, regionalDiplomaPack);
    const snapshotText = cloudArchiveWireText(snapshot); bounded(snapshotText, CLOUD_REVIEW_LIMITS.inputBytes);
    const inputId = await cloudArchiveHash(snapshotText); await session(scope);
    return Object.freeze({ ...scope, inputId, snapshotText, originalText: cloudArchiveWireText(snapshot.original), expectedUpdatedAt });
  }
  async function commitCapture(scope: CloudScope, input: CloudCaptureRequest) {
    scope = scopeSchema.parse(scope); const prepared = captureRequestSchema.parse(input); assertScope(prepared, scope); await session(scope);
    const candidate = await checkedInput({ schemaVersion: 1, ...scope, inputId: prepared.inputId, capturedAt: new Date().toISOString(), snapshotText: prepared.snapshotText }, scope, prepared.inputId);
    assertCloudArchiveAttachmentSupport(candidate.snapshot.original.chapters);
    if (candidate.snapshot.createdAt !== prepared.expectedUpdatedAt || cloudArchiveWireText(candidate.snapshot.original) !== prepared.originalText) throw new Error('The prepared cloud input was changed.');
    const raw = await request(scope, 'capture', { inputId: prepared.inputId, snapshotText: prepared.snapshotText,
      originalText: prepared.originalText, expectedUpdatedAt: prepared.expectedUpdatedAt });
    const copy = await checkedInput(raw, scope, prepared.inputId); await session(scope); return copy;
  }
  return {
    get, prepareCapture, commitCapture,
    async capture(scope: CloudScope, expectedUpdatedAt: string) {
      return commitCapture(scope, await prepareCapture(scope, expectedUpdatedAt));
    },
    async list(scope: CloudScope) {
      scope = scopeSchema.parse(scope);
      const headers = z.array(inputHeaderSchema).max(CLOUD_REVIEW_LIMITS.copies).parse(await request(scope, 'list-inputs'));
      const seen = new Set<string>();
      for (const header of headers) { assertScope(header, scope); if (seen.has(header.inputId)) throw new Error('Cloud history contains a repeated input.'); seen.add(header.inputId); }
      await session(scope); return headers;
    },
    async listReceipts(scope: CloudScope) {
      scope = scopeSchema.parse(scope);
      const headers = z.array(receiptHeaderSchema).max(CLOUD_REVIEW_LIMITS.receipts).parse(await request(scope, 'list-receipts'));
      const seen = new Set<string>();
      for (const header of headers) { assertScope(header, scope); checkedKey(keySchema.strip().parse(header)); const id = cloudArchiveWireText(keySchema.strip().parse(header)); if (seen.has(id)) throw new Error('Cloud history contains a repeated check.'); seen.add(id); }
      await session(scope); return headers;
    },
    async getReceipt(scope: CloudScope, input: CloudReviewKey) {
      scope = scopeSchema.parse(scope); const key = checkedKey(input);
      const copy = await get(scope, key.inputId);
      if (!copy) throw new Error('The original cloud input is unavailable. No check was verified.');
      const raw = await request(scope, 'get-receipt', { ...key });
      if (raw == null) return null;
      const wire = receiptWireSchema.parse(raw); assertScope(wire, scope);
      if (cloudArchiveWireText(keySchema.strip().parse(wire)) !== cloudArchiveWireText(key)) throw new Error('Cloud returned a different saved check.');
      bounded(wire.receiptText, CLOUD_REVIEW_LIMITS.receiptBytes);
      const receipt = await checkedReceipt(JSON.parse(wire.receiptText), key, copy); await session(scope); return receipt;
    },
    async saveReceipt(scope: CloudScope, input: CloudReviewKey, raw: unknown) {
      scope = scopeSchema.parse(scope); const key = checkedKey(input), copy = await get(scope, key.inputId);
      if (!copy) throw new Error('Keep the exact input in cloud history before its check.');
      const receipt = await checkedReceipt(raw, key, copy), receiptText = cloudArchiveWireText(receipt);
      bounded(receiptText, CLOUD_REVIEW_LIMITS.receiptBytes);
      const wire = receiptWireSchema.parse(await request(scope, 'save-receipt', { ...key, receiptText })); assertScope(wire, scope);
      if (cloudArchiveWireText(keySchema.strip().parse(wire)) !== cloudArchiveWireText(key)) throw new Error('Cloud acknowledged a different saved check.');
      bounded(wire.receiptText, CLOUD_REVIEW_LIMITS.receiptBytes);
      const stored = await checkedReceipt(JSON.parse(wire.receiptText), key, copy); await session(scope); return stored;
    },
  };
}
