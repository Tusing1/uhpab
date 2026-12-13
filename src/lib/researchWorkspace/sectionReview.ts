import { z } from 'zod';
import { humanizeResearchText } from '@/lib/humanReviewEngine';
import { savedSectionReferenceSchema, type ResolvedSavedSection } from './sectionHandoff';
import { revisionBindingSchema, sameRevision } from './contracts';
import type { RevisionScope } from './revisionArchive';

export const SECTION_REVIEW_ENGINE = 'local-section-wording-1';
export const SECTION_REVIEW_LIMITS = { characters: 200_000, bytesPerReceipt: 2_000_000, receiptsPerProject: 100 } as const;
const receiptSchema = z.object({
  schemaVersion: z.literal(1), engineVersion: z.literal(SECTION_REVIEW_ENGINE),
  reference: savedSectionReferenceSchema, binding: revisionBindingSchema,
  createdAt: z.string().datetime({ offset: true }), originalText: z.string(), suggestedText: z.string(),
  findings: z.array(z.object({ id: z.string(), label: z.string(), description: z.string(), suggestion: z.string(), quotes: z.array(z.string()) }).strict()),
  warnings: z.array(z.string()),
}).strict();
export type SavedSectionReview = z.infer<typeof receiptSchema>;
const headerSchema = receiptSchema.pick({ schemaVersion: true, reference: true, binding: true, createdAt: true }).extend({ engineVersion: z.string().min(1).max(200) }).strip();
export type SectionReviewHeader = z.infer<typeof headerSchema>;
const freezeDeep = <T>(value: T): T => {
  if (value && typeof value === 'object') { Object.values(value).forEach(freezeDeep); Object.freeze(value); }
  return value;
};

export function reviewSavedSection(section: ResolvedSavedSection, createdAt = new Date().toISOString()): SavedSectionReview {
  if (section.text.length > SECTION_REVIEW_LIMITS.characters) throw new Error('This section exceeds the private local-review budget. Its saved text is unchanged; nothing was shortened.');
  const result = humanizeResearchText(section.text);
  const warnings = [...result.warnings];
  const protectedLiterals = (text: string) => ({
    numbers: text.match(/[+-]?\d+(?:[.,]\d+)*(?:[eE][+-]?\d+)?%?/g) || [],
    citations: text.match(/\[[^\]\r\n]*\d+[^\]\r\n]*\]|\([^()\r\n]*\b(?:19|20)\d{2}[a-z]?\b[^()\r\n]*\)/g) || [],
  });
  const preserved = JSON.stringify(protectedLiterals(section.text)) === JSON.stringify(protectedLiterals(result.revisedText));
  if (!preserved) warnings.push('No automatic replacement is offered because the local cleanup changed a numeric or citation marker. Keep the original and correct that passage manually.');
  const findings = result.signals.flatMap(signal => {
    const quotes = [...new Set(signal.matches.map(match => match.text).filter(quote => section.text.includes(quote)))];
    if (!quotes.length) { warnings.push(`A spacing-normalised ${signal.label.toLowerCase()} signal could not be attached to an exact passage; no passage was inferred.`); return []; }
    return [{ id: signal.id, label: signal.label, description: signal.description, suggestion: signal.suggestion, quotes }];
  });
  return freezeDeep(receiptSchema.parse({ schemaVersion: 1, engineVersion: SECTION_REVIEW_ENGINE,
    reference: { ...section.reference, purpose: 'review' }, binding: section.binding, createdAt,
    originalText: section.text, suggestedText: preserved ? result.revisedText : section.text, findings, warnings }));
}

export function verifySavedSectionReview(input: unknown, section: ResolvedSavedSection) {
  const receipt = receiptSchema.parse(input);
  if (!sameRevision(receipt.binding, section.binding) || JSON.stringify(receipt) !== JSON.stringify(reviewSavedSection(section, receipt.createdAt))) throw new Error('This stored review does not match the saved input and current engine. The original has not been changed.');
  return freezeDeep(receipt);
}

/** Private device-only receipts, never academic marking or server authorisation. */
export function createSectionReviewStore(factory: IDBFactory | undefined = globalThis.indexedDB) {
  const DATABASE = 'uhpab-section-review-trial', STORE = 'reviews';
  const keyFor = (section: ResolvedSavedSection) => [section.binding.ownerId, section.binding.projectId, section.reference.inputId, section.reference.sectionId, section.reference.componentId, SECTION_REVIEW_ENGINE];
  const open = () => new Promise<IDBDatabase>((resolve, reject) => {
    if (!factory) { reject(new Error('Review storage is unavailable. Your manuscript is unchanged.')); return; }
    const request = factory.open(DATABASE, 1); let blocked = false;
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(STORE, { keyPath: ['binding.ownerId', 'binding.projectId', 'reference.inputId', 'reference.sectionId', 'reference.componentId', 'engineVersion'] });
      store.createIndex('project', ['binding.ownerId', 'binding.projectId']);
    };
    request.onblocked = () => { blocked = true; reject(new Error('Close older private review tabs and retry.')); };
    request.onerror = () => reject(new Error('The private review archive could not be opened.'));
    request.onsuccess = () => { if (blocked) { request.result.close(); return; } request.result.onversionchange = () => request.result.close(); resolve(request.result); };
  });
  return {
    async list(scope: RevisionScope): Promise<SectionReviewHeader[]> {
      scope = z.object({ ownerId: z.string().trim().min(1).max(200), projectId: z.string().trim().min(1).max(200) }).strict().parse(scope);
      const db = await open();
      const values = await new Promise<unknown[]>((resolve, reject) => {
        const tx = db.transaction(STORE, 'readonly'), request = tx.objectStore(STORE).index('project').getAll([scope.ownerId, scope.projectId], SECTION_REVIEW_LIMITS.receiptsPerProject + 1);
        let values: unknown[] = []; request.onsuccess = () => { values = request.result; };
        tx.oncomplete = () => { db.close(); resolve(values); };
        tx.onabort = tx.onerror = () => { db.close(); reject(new Error('Review history could not be read. Existing receipts have not been replaced.')); };
      });
      if (values.length > SECTION_REVIEW_LIMITS.receiptsPerProject) throw new Error('Review history exceeds the private trial limit. Nothing has been removed.');
      return values.map(value => {
        const parsed = headerSchema.safeParse(value);
        if (!parsed.success) throw new Error('A stored review has invalid history details. No current status was verified. Your writing is unchanged.');
        const header = parsed.data;
        if (header.binding.ownerId !== scope.ownerId || header.binding.projectId !== scope.projectId || header.reference.projectId !== scope.projectId) throw new Error('Review history contains a different account or project. No history was verified.');
        return freezeDeep(header);
      }).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    },
    async get(section: ResolvedSavedSection) {
      const db = await open();
      const value = await new Promise<unknown>((resolve, reject) => {
        const tx = db.transaction(STORE, 'readonly'), request = tx.objectStore(STORE).get(keyFor(section)); let value: unknown;
        request.onsuccess = () => { value = request.result; };
        tx.oncomplete = () => { db.close(); resolve(value); };
        tx.onabort = tx.onerror = () => { db.close(); reject(new Error('The saved review could not be read. Your draft is unchanged.')); };
      });
      return value ? verifySavedSectionReview(value, section) : null;
    },
    async save(section: ResolvedSavedSection, input: SavedSectionReview) {
      const receipt = verifySavedSectionReview(input, section);
      if (new TextEncoder().encode(JSON.stringify(receipt)).length > SECTION_REVIEW_LIMITS.bytesPerReceipt) throw new Error('This review exceeds the private receipt budget. It has not replaced an earlier result.');
      const db = await open();
      const stored = await new Promise<unknown>((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite'), store = tx.objectStore(STORE), request = store.get(keyFor(section));
        let result: unknown = receipt, reason = 'The review could not be kept on this device. Your manuscript and earlier receipts are unchanged.';
        request.onsuccess = () => {
          if (request.result) { result = request.result; return; }
          const count = store.index('project').count([section.binding.ownerId, section.binding.projectId]);
          count.onsuccess = () => {
            if (count.result >= SECTION_REVIEW_LIMITS.receiptsPerProject) { reason = 'The private review archive is full. Earlier receipts have not been deleted.'; tx.abort(); return; }
            store.add(receipt);
          };
        };
        tx.oncomplete = () => { db.close(); resolve(result); };
        tx.onabort = tx.onerror = () => { db.close(); reject(new Error(reason)); };
      });
      return verifySavedSectionReview(stored, section);
    },
  };
}
