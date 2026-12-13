import { z } from 'zod';
import { projectFromDatabase } from '@/lib/projectPersistence';
import { buildMarkedPlagiarismReport, localReviewScope } from '@/lib/researchTextMarkers';
import { extractResearchCitations, parseResearchReferences } from '@/lib/researchCitations';
import { stripHtmlWithBreaks } from '@/lib/uhpabWritingEngine';
import { revisionBindingSchema, sameRevision } from './contracts';
import { snapshotLegacyProject } from './legacySnapshot';
import { savedSectionReferenceSchema, savedSectionReferenceFromSearch, sectionFromArchivedInput, resolveSavedSection, type SavedSectionReference } from './sectionHandoff';
import type { ArchivedProjectRevision, RevisionScope } from './revisionArchive';
import type { OverviewHost } from './projectOverviewHistory';

export const SAVED_SOURCE_USE_ENGINE = 'saved-source-use-1';
export const SAVED_SOURCE_USE_LIMITS = { characters: 200_000, citations: 500, receiptsPerProject: 100, bytesPerReceipt: 2_000_000 } as const;
const nonempty = z.string().trim().min(1).max(200);
const scopeSchema = z.object({ ownerId: nonempty, projectId: z.string().regex(/^[A-Za-z0-9_-]+$/).max(200) }).strict();
const reviewReference = savedSectionReferenceSchema.refine(reference => reference.purpose === 'review' && /^[A-Za-z0-9_-]+$/.test(reference.projectId));
export const sourceUseHeaderSchema = z.object({ schemaVersion: z.literal(1), engineVersion: nonempty, reference: reviewReference, binding: revisionBindingSchema, checkedAt: z.string().datetime({ offset: true }) }).strip();
const countsSchema = z.object({ passages: z.number().int().min(0).max(14), cues: z.number().int().min(0).max(14), common: z.number().int().min(0).max(14), citations: z.number().int().min(0).max(500), unmatched: z.number().int().min(0).max(500) }).strict();
const receiptSchema = sourceUseHeaderSchema.extend({ scope: z.string(), passages: z.array(z.object({ number: z.number().int().min(1).max(14), text: z.string().min(1), category: z.enum(['common', 'citation-cue', 'review', 'no-cue']), detail: z.string() }).strict()).max(14), citations: z.array(z.object({ key: z.string(), text: z.string(), listed: z.boolean() }).strict()).max(500), counts: countsSchema }).strict();
export type SavedSourceUseReceipt = z.infer<typeof receiptSchema>;
const freeze = <T>(value: T): T => { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };

export function savedSourceUseReference(search: string) {
  return reviewReference.parse(savedSectionReferenceFromSearch(search));
}
export function savedSourceUseHref(input: SavedSectionReference) {
  const reference = reviewReference.parse({ ...input, purpose: 'review' });
  return `/plagiarism-checker?${new URLSearchParams(reference)}`;
}
export function buildSavedSourceUseReceipt(copy: ArchivedProjectRevision, input: SavedSectionReference, checkedAt = new Date().toISOString()) {
  const reference = reviewReference.parse(input), source = sectionFromArchivedInput(reference, copy);
  if (source.text.length > SAVED_SOURCE_USE_LIMITS.characters) throw new Error('This saved section exceeds the local source-use budget. Nothing was shortened or sent away.');
  const project = projectFromDatabase(copy.snapshot.original as unknown as Parameters<typeof projectFromDatabase>[0]);
  const references = project.chapters.references as { content?: unknown; items?: Array<{ reference?: unknown }> } | undefined;
  const referenceText = [references?.content, ...(Array.isArray(references?.items) ? references.items.map(item => item?.reference) : [])].filter((value): value is string => typeof value === 'string').map(stripHtmlWithBreaks).join('\n\n');
  const keys = new Set(parseResearchReferences(referenceText).map(reference => reference.key).filter(Boolean));
  const found = reference.sectionId === 'references' ? [] : [...new Map(source.text.split(/\n\s*\n/).flatMap(extractResearchCitations).map(citation => [citation.key, citation])).values()];
  if (found.length > SAVED_SOURCE_USE_LIMITS.citations) throw new Error('This section exceeds the local citation-key budget. No partial citation result was saved.');
  const citations = found.map(citation => ({ key: citation.key, text: citation.text, listed: keys.has(citation.key) }));
  const passages = buildMarkedPlagiarismReport(source.text).passages.map((passage, index) => {
    if (!source.text.replace(/\s+/g, ' ').includes(passage.text.replace(/\s+/g, ' '))) throw new Error('A sampled passage could not be traced to its saved text. No result was saved.');
    const category = passage.tone === 'common' ? 'common' as const : passage.tone === 'citation' ? 'citation-cue' as const : ['high', 'moderate', 'missing'].includes(passage.tone) ? 'review' as const : 'no-cue' as const;
    const detail = category === 'common' ? 'Recognised common research wording or report metadata; excluded from wording attention. This is not evidence of originality.' : category === 'citation-cue' ? 'A citation-like marker or year was detected. It may be a date rather than a source citation; check the author-year alignment separately.' : category === 'review' ? 'A configured phrase or long uncited sentence needs source-use judgment. This is not an identified copied passage or a verified source match.' : 'No configured cue was detected in this sample. This does not establish originality or adequate source support.';
    return { number: index + 1, text: passage.text, category, detail };
  });
  return freeze(receiptSchema.parse({ schemaVersion: 1, engineVersion: SAVED_SOURCE_USE_ENGINE, reference, binding: source.binding, checkedAt, scope: `${localReviewScope} Passage numbering is not page numbering; sample spacing may be normalised. Author-year alignment below covers detected keys in the saved section, not only the sample. Reference entries are not checked as narrative citations. Listed keys do not prove publication existence, accurate quotation or factual support.`, passages, citations, counts: { passages: passages.length, cues: passages.filter(p => p.category === 'review').length, common: passages.filter(p => p.category === 'common').length, citations: citations.length, unmatched: citations.filter(c => !c.listed).length } }));
}
export function verifySavedSourceUseReceipt(raw: unknown, copy: ArchivedProjectRevision) {
  const receipt = receiptSchema.parse(raw);
  if (receipt.engineVersion !== SAVED_SOURCE_USE_ENGINE || !sameRevision(receipt.binding, copy.snapshot.binding)) throw new Error('This source-use check does not match its saved input or checker.');
  const expected = buildSavedSourceUseReceipt(copy, receipt.reference, receipt.checkedAt);
  if (JSON.stringify(receipt) !== JSON.stringify(expected)) throw new Error('This stored source-use result does not match the preserved input. No current check was verified.');
  return freeze(receipt);
}

export function createSavedSourceUseStore(factory: IDBFactory | undefined = globalThis.indexedDB) {
  const database = 'uhpab-saved-source-use-trial', name = 'checks';
  const key = (scope: RevisionScope, reference: SavedSectionReference) => [scope.ownerId, scope.projectId, reference.inputId, reference.sectionId, reference.componentId, SAVED_SOURCE_USE_ENGINE];
  const validate = (scope: RevisionScope, reference?: SavedSectionReference) => { scopeSchema.parse(scope); if (reference && reviewReference.parse(reference).projectId !== scope.projectId) throw new Error('This source-use check belongs to another project.'); };
  const open = () => new Promise<IDBDatabase>((resolve, reject) => {
    if (!factory) { reject(new Error('Saved source-use storage is unavailable. Nothing was replaced.')); return; }
    const request = factory.open(database, 1); let blocked = false;
    request.onupgradeneeded = () => { const store = request.result.createObjectStore(name, { keyPath: ['binding.ownerId', 'binding.projectId', 'reference.inputId', 'reference.sectionId', 'reference.componentId', 'engineVersion'] }); store.createIndex('scope', ['binding.ownerId', 'binding.projectId']); };
    request.onblocked = () => { blocked = true; reject(new Error('Close older source-use tabs before retrying.')); };
    request.onerror = () => reject(new Error('Saved source-use storage could not be opened.'));
    request.onsuccess = () => { if (blocked) { request.result.close(); return; } request.result.onversionchange = () => request.result.close(); resolve(request.result); };
  });
  return {
    async list(scope: RevisionScope) {
      validate(scope); const db = await open();
      const values = await new Promise<unknown[]>((resolve, reject) => { const tx = db.transaction(name, 'readonly'), request = tx.objectStore(name).index('scope').getAll([scope.ownerId, scope.projectId], SAVED_SOURCE_USE_LIMITS.receiptsPerProject + 1); let values: unknown[] = []; request.onsuccess = () => { values = request.result; }; tx.oncomplete = () => { db.close(); resolve(values); }; tx.onabort = tx.onerror = () => { db.close(); reject(new Error('Source-use history could not be read.')); }; });
      if (values.length > SAVED_SOURCE_USE_LIMITS.receiptsPerProject) throw new Error('Source-use history exceeds its local limit. Nothing was removed.');
      return values.map(raw => { const header = sourceUseHeaderSchema.parse(raw); if (header.binding.ownerId !== scope.ownerId || header.binding.projectId !== scope.projectId || header.reference.projectId !== scope.projectId) throw new Error('Source-use history contains another account or project.'); return freeze(header); }).sort((a, b) => Date.parse(b.checkedAt) - Date.parse(a.checkedAt));
    },
    async get(scope: RevisionScope, reference: SavedSectionReference) {
      validate(scope, reference); const db = await open();
      return new Promise<unknown>((resolve, reject) => { const tx = db.transaction(name, 'readonly'), request = tx.objectStore(name).get(key(scope, reference)); let raw: unknown = null; request.onsuccess = () => { raw = request.result || null; }; tx.oncomplete = () => { db.close(); resolve(raw); }; tx.onabort = tx.onerror = () => { db.close(); reject(new Error('Saved source-use check could not be read.')); }; });
    },
    async save(copy: ArchivedProjectRevision, raw: SavedSourceUseReceipt) {
      const receipt = verifySavedSourceUseReceipt(raw, copy), scope = { ownerId: receipt.binding.ownerId, projectId: receipt.binding.projectId }; validate(scope, receipt.reference);
      if (new TextEncoder().encode(JSON.stringify(receipt)).length > SAVED_SOURCE_USE_LIMITS.bytesPerReceipt) throw new Error('The source-use result exceeds its local budget. Nothing was removed.');
      const db = await open(), result = await new Promise<unknown>((resolve, reject) => {
        const tx = db.transaction(name, 'readwrite'), store = tx.objectStore(name), request = store.get(key(scope, receipt.reference)); let value: unknown = receipt, reason = 'Source-use check could not be saved. Your manuscript is unchanged.';
        request.onsuccess = () => { if (request.result) { value = request.result; return; } const count = store.index('scope').count([scope.ownerId, scope.projectId]); count.onsuccess = () => { if (count.result >= SAVED_SOURCE_USE_LIMITS.receiptsPerProject) { reason = 'Source-use storage is full. Earlier checks have not been deleted.'; tx.abort(); return; } store.add(receipt); }; };
        tx.oncomplete = () => { db.close(); resolve(value); }; tx.onabort = tx.onerror = () => { db.close(); reject(new Error(reason)); };
      });
      return verifySavedSourceUseReceipt(result, copy);
    },
  };
}
export type SavedSourceUseHost = OverviewHost & { sourceUse: ReturnType<typeof createSavedSourceUseStore> };
async function readOwned(host: SavedSourceUseHost) {
  scopeSchema.parse({ ownerId: host.ownerId, projectId: host.projectId });
  const project = await host.readSaved({ ownerId: host.ownerId, projectId: host.projectId });
  if (!project || project.userId !== host.ownerId || project.id !== host.projectId) throw new Error('This saved project is unavailable in the current account.');
  return structuredClone(project);
}
export async function openSavedSourceUse(input: unknown, host: SavedSourceUseHost) {
  const reference = reviewReference.parse(input); if (reference.projectId !== host.projectId) throw new Error('Open source-use checking from its own project.');
  const initial = await readOwned(host), snapshot = await snapshotLegacyProject(initial, host.ownerId);
  const source = await resolveSavedSection(reference, host.ownerId, host.archive, host.readSaved), scope = { ownerId: host.ownerId, projectId: host.projectId };
  const copy = await host.archive.get(scope, reference.inputId); if (!copy) throw new Error('This original source-use input is unavailable. Nothing was substituted.');
  const raw = await host.sourceUse.get(scope, reference), receipt = raw ? verifySavedSourceUseReceipt(raw, copy) : null;
  if (receipt && JSON.stringify(receipt.reference) !== JSON.stringify(reference)) throw new Error('The stored source-use result belongs to a different saved section. Nothing was substituted.');
  const headers = await host.sourceUse.list(scope), checkerChanged = !receipt && headers.some(h => h.reference.inputId === reference.inputId && h.reference.sectionId === reference.sectionId && h.reference.componentId === reference.componentId && h.engineVersion !== SAVED_SOURCE_USE_ENGINE);
  const wordingReview = await host.reviews.get(source), latest = await readOwned(host);
  if (!sameRevision(snapshot.binding, (await snapshotLegacyProject(latest, host.ownerId)).binding)) throw new Error('The saved project changed while opening source-use review. Reload the saved check; nothing was replaced.');
  return { source, receipt, checkerChanged, wordingReviewAvailable: !!wordingReview, project: projectFromDatabase(copy.snapshot.original as unknown as Parameters<typeof projectFromDatabase>[0]), latestProject: latest };
}
export type SavedSourceUseView = Awaited<ReturnType<typeof openSavedSourceUse>>;
export async function checkSavedSourceUse(input: SavedSectionReference, host: SavedSourceUseHost) {
  const opened = await openSavedSourceUse(input, host);
  if (opened.source.status !== 'current') throw new Error('This check belongs to an earlier saved version. Open the current version in project history before starting a new check.');
  if (!opened.receipt) {
    const copy = await host.archive.get({ ownerId: host.ownerId, projectId: host.projectId }, input.inputId); if (!copy) throw new Error('The original source-use input is unavailable.');
    const prepared = buildSavedSourceUseReceipt(copy, input), latest = await openSavedSourceUse(input, host);
    if (latest.source.status !== 'current') throw new Error('The saved section changed before its result could be stored. Nothing was replaced.');
    await host.sourceUse.save(copy, prepared);
  }
  return openSavedSourceUse(input, host);
}
export function savedSourceUseText(view: SavedSourceUseView) {
  if (!view.receipt) throw new Error('Run and verify this saved source-use check before downloading it.');
  return [`LOCAL SOURCE-USE REVIEW - NOT A PLAGIARISM CERTIFICATE`, view.project.title, `${view.source.reference.sectionId}.${view.source.reference.componentId}`, `Saved input: ${view.source.reference.inputId}`, `Checker: ${view.receipt.engineVersion}`, `Checked: ${view.receipt.checkedAt}`, `Version status: ${view.source.status === 'current' ? 'Current saved input' : 'Earlier saved input'}`, view.receipt.scope, ...view.receipt.passages.map(p => `Sample ${p.number}: ${p.category}\n${p.text}\n${p.detail}`), 'AUTHOR-YEAR KEY ALIGNMENT ONLY', ...view.receipt.citations.map(c => `${c.text}: ${c.listed ? 'Listed reference key' : 'No listed key detected'}`), 'No internet, publication or student-paper databases were searched. No plagiarism, originality, confidence or academic score was awarded.'].join('\n\n');
}
