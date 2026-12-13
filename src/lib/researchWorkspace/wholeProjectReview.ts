import { z } from 'zod';
import type { Project } from '@/types';
import { projectFromDatabase } from '@/lib/projectPersistence';
import { projectReviewText } from '@/lib/projectReviewText';
import { projectReferenceCount } from '@/lib/projectReferences';
import { extractResearchCitations, parseResearchReferences } from '@/lib/researchCitations';
import { proposalStructure, reportStructure } from '@/data/uhpabGuidelines';
import { stripHtmlWithBreaks } from '@/lib/uhpabWritingEngine';
import { revisionBindingSchema, sameRevision } from './contracts';
import { regionalDiplomaPack } from './curriculumPacks';
import { snapshotLegacyProject } from './legacySnapshot';
import { revisionRelationship, type ArchivedProjectRevision, type RevisionScope } from './revisionArchive';
import { inspectActualStudyData } from './studyData';
import { inspectFindingsPublication } from './objectiveFindings';
import { inspectReportWording } from './reportWording';
import type { StudyJourneyHost } from './studyJourney';

export const WHOLE_PROJECT_REVIEW_ENGINE = 'local-project-structure-2';
export const WHOLE_PROJECT_REVIEW_LIMITS = { characters: 1_000_000, bytesPerReceipt: 2_000_000, receiptsPerProject: 100 } as const;
const id = z.string().regex(/^[A-Za-z0-9_-]+$/).max(200), hash = z.string().regex(/^[a-f0-9]{64}$/), nonempty = z.string().trim().min(1).max(200);
export const wholeReviewReferenceSchema = z.object({ projectId: id, inputId: hash }).strict();
export type WholeReviewReference = z.infer<typeof wholeReviewReferenceSchema>;
export function wholeReviewProjectId(search: string) {
  const projects = new URLSearchParams(search).getAll('project'), parsed = id.safeParse(projects[0]);
  return projects.length === 1 && parsed.success ? parsed.data : null;
}
const checkSchema = z.object({ id: nonempty, sectionId: nonempty, componentId: nonempty, label: z.string().min(1).max(500), status: z.enum(['text-present', 'text-missing', 'recorded', 'needs-attention', 'not-verified']), detail: z.string().max(4000), quote: z.string().max(240), action: z.enum(['write', 'wording', 'findings', 'report-wording', 'overview']) }).strict();
export type WholeProjectCheck = z.infer<typeof checkSchema>;
const receiptHeaderSchema = z.object({ schemaVersion: z.literal(1), engineVersion: nonempty, inputId: hash, binding: revisionBindingSchema, documentType: z.enum(['proposal', 'report']), checkedAt: z.string().datetime({ offset: true }) });
const receiptSchema = receiptHeaderSchema.extend({ manuscriptHash: hash, checks: z.array(checkSchema).max(200), counts: z.object({ textPresent: z.number().int().min(0), textMissing: z.number().int().min(0), notices: z.number().int().min(0) }).strict() }).strict();
export type WholeProjectReceipt = z.infer<typeof receiptSchema>;
const digest = async (value: unknown) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value)))), byte => byte.toString(16).padStart(2, '0')).join('');
const object = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const plain = (value: unknown) => typeof value === 'string' ? stripHtmlWithBreaks(value).trim() : '';
const scopeSchema = z.object({ ownerId: nonempty, projectId: id }).strict();

export function wholeReviewReferenceFromSearch(search: string) {
  const values = new URLSearchParams(search);
  if (values.getAll('project').length !== 1 || values.getAll('reviewInput').length !== 1) throw new Error('This saved-version link is incomplete or repeated. Reopen review from the project.');
  return wholeReviewReferenceSchema.parse({ projectId: values.get('project'), inputId: values.get('reviewInput') });
}
export const wholeReviewHref = (input: WholeReviewReference) => { const reference = wholeReviewReferenceSchema.parse(input); return `/document-analysis?${new URLSearchParams({ project: reference.projectId, reviewInput: reference.inputId })}`; };

function originalProject(copy: ArchivedProjectRevision) {
  return projectFromDatabase(copy.snapshot.original as unknown as Parameters<typeof projectFromDatabase>[0]);
}

export async function buildWholeProjectReceipt(copy: ArchivedProjectRevision, checkedAt = new Date().toISOString()): Promise<WholeProjectReceipt> {
  const project = originalProject(copy), policy = regionalDiplomaPack;
  if (copy.snapshot.binding.curriculumPackId !== policy.id || copy.snapshot.binding.curriculumPackVersion !== policy.version) throw new Error('This saved version uses a different guide. Keep the original; review a current saved version.');
  const text = projectReviewText(project);
  if (text.length > WHOLE_PROJECT_REVIEW_LIMITS.characters) throw new Error('This saved manuscript exceeds the local whole-review budget. Nothing was shortened or sent away.');
  const structure = project.type === 'report' ? reportStructure : proposalStructure, checks: WholeProjectCheck[] = [], citationInputs: string[] = [];
  for (const [sectionId, group] of Object.entries(structure)) {
    const entries = Object.entries(group.sections || {});
    const fields = entries.length ? entries.filter(([key]) => key !== 'researchObjectives') : [['content', group]] as const;
    for (const [componentId, section] of fields) {
      let saved = plain(object(project.chapters[sectionId])[componentId]);
      if (sectionId === 'preliminaryPages' && componentId === 'titlePage') saved = [project.title.trim(), saved].filter(Boolean).join('\n');
      if (sectionId === 'references') {
        const references = object(project.chapters.references);
        saved = [plain(references.content), ...(Array.isArray(references.items) ? references.items.map(item => plain(object(item).reference)) : [])].filter(Boolean).join('\n\n');
      }
      if (sectionId !== 'references' && !(sectionId === 'preliminaryPages' && componentId === 'titlePage')) citationInputs.push(saved);
      const managedFindings = project.type === 'report' && sectionId === 'chapter4' && componentId === 'objectiveFindings';
      const reportWording = project.type === 'report' && sectionId === 'chapter5' && ['discussionOfFindings', 'conclusions'].includes(componentId);
      checks.push({ id: `text:${sectionId}.${componentId}`, sectionId, componentId, label: section.title, status: saved ? 'text-present' : 'text-missing', detail: saved ? 'Saved text is present. Its quality, accuracy and academic marks have not been assessed.' : 'No saved manuscript text was found here. Generated or unsaved prefilled pages are not counted.', quote: saved.slice(0, 240), action: managedFindings ? 'findings' : reportWording && saved ? 'report-wording' : saved && sectionId !== 'references' ? 'wording' : 'write' });
    }
  }
  const referenceValues = object(project.chapters.references);
  const referenceText = [plain(referenceValues.content), ...(Array.isArray(referenceValues.items) ? referenceValues.items.map(item => plain(object(item).reference)) : [])].join('\n\n');
  const keys = new Set(parseResearchReferences(referenceText).map(reference => reference.key).filter(Boolean));
  // App-added headings are not part of a narrative citation's author name.
  const citations = [...new Map(citationInputs.flatMap(input => input.split(/\n\s*\n/).flatMap(extractResearchCitations)).map(citation => [citation.key, citation])).values()], unmatched = citations.filter(citation => !keys.has(citation.key));
  checks.push({ id: 'reference-alignment', sectionId: 'references', componentId: 'content', label: 'Author-year reference alignment', status: unmatched.length ? 'needs-attention' : 'not-verified', detail: unmatched.length ? `${unmatched.length} author-year citation${unmatched.length === 1 ? ' was' : 's were'} not aligned to listed reference keys: ${unmatched.map(citation => citation.text).join('; ').slice(0, 2500)}. This does not verify source existence or support.` : `${projectReferenceCount(project.chapters.references)} reference entries listed; ${citations.length} author-year citation keys detected. No unmatched keys were detected, but source existence, support and other citation styles are not verified.`, quote: '', action: 'write' });
  if (project.type === 'report') {
    const summary = await inspectActualStudyData(project), findings = await inspectFindingsPublication(project), wording = await inspectReportWording(project);
    checks.push({ id: 'actual-study-summary', sectionId: 'chapter4', componentId: 'introduction', label: 'Student-entered study summary', status: summary.status === 'recorded' ? 'recorded' : 'needs-attention', detail: summary.status === 'recorded' ? 'A student-declared anonymized summary is recorded for this saved study context. Underlying research data is not independently verified.' : 'The study summary is missing, changed or invalid. Review it from the project overview before drafting from findings.', quote: '', action: 'overview' });
    const complete = !findings.inspection.requirement && findings.inspection.choices.length > 0 && findings.inspection.covered === findings.inspection.choices.length;
    checks.push({ id: 'objective-findings', sectionId: 'chapter4', componentId: 'objectiveFindings', label: 'Saved findings and objective coverage', status: complete && findings.status === 'current' ? 'recorded' : 'needs-attention', detail: `${findings.inspection.choices.length ? `${findings.inspection.covered} of ${findings.inspection.choices.length} usable saved objectives have current tables.` : 'No usable saved objectives were found.'} ${findings.status === 'current' ? 'The manuscript and managed table register match those tables.' : 'The table manuscript is missing or needs reconciliation.'} This is coverage and consistency, not marks or data verification.`, quote: '', action: 'findings' });
    for (const section of wording.sections) checks.push({ id: `wording:${section.id}`, sectionId: 'chapter5', componentId: section.id, label: `${section.label}: saved wording record`, status: 'not-verified', detail: section.status === 'current' ? 'The saved wording correction matches this section and its evidence context. This does not verify the research claims.' : section.status === 'changed' ? 'An earlier wording correction refers to different text or evidence. It is not a current check.' : 'No saved correction record exists for this section. Text presence is not wording, factual or supervisor approval.', quote: '', action: 'report-wording' });
  }
  checks.push({ id: 'unassessed-output', sectionId: 'appendices', componentId: 'tools', label: 'Layout, pages, files and originality', status: 'not-verified', detail: 'Image-file contents, scanned pages, physical layout, page numbering, verified originality and supervisor approval are not checked by this local text review. Inspect the exported document separately.', quote: '', action: 'overview' });
  return receiptSchema.parse({ schemaVersion: 1, engineVersion: WHOLE_PROJECT_REVIEW_ENGINE, inputId: copy.inputId, binding: copy.snapshot.binding, documentType: project.type, checkedAt, manuscriptHash: await digest(text), checks, counts: { textPresent: checks.filter(check => check.status === 'text-present').length, textMissing: checks.filter(check => check.status === 'text-missing').length, notices: checks.filter(check => !['text-present', 'text-missing'].includes(check.status)).length } });
}

export async function verifyWholeProjectReceipt(raw: unknown, copy: ArchivedProjectRevision) {
  const receipt = receiptSchema.parse(raw);
  if (receipt.engineVersion !== WHOLE_PROJECT_REVIEW_ENGINE || receipt.inputId !== copy.inputId || !sameRevision(receipt.binding, copy.snapshot.binding)) throw new Error('This whole-project check does not match its saved input or checker.');
  const expected = await buildWholeProjectReceipt(copy, receipt.checkedAt);
  if (JSON.stringify(receipt) !== JSON.stringify(expected)) throw new Error('The stored check does not match the preserved input. No current result was verified.');
  return Object.freeze(receipt);
}

export function createWholeProjectReviewStore(factory: IDBFactory | undefined = globalThis.indexedDB) {
  const database = 'uhpab-whole-project-review-trial', storeName = 'checks';
  const open = () => new Promise<IDBDatabase>((resolve, reject) => {
    if (!factory) { reject(new Error('Local whole-review storage is unavailable. Your manuscript is unchanged.')); return; }
    const request = factory.open(database, 1); let blocked = false;
    request.onupgradeneeded = () => { const store = request.result.createObjectStore(storeName, { keyPath: ['binding.ownerId', 'binding.projectId', 'inputId', 'engineVersion'] }); store.createIndex('scope', ['binding.ownerId', 'binding.projectId']); };
    request.onblocked = () => { blocked = true; reject(new Error('Close older whole-review tabs before retrying.')); };
    request.onerror = () => reject(new Error('Saved whole-review storage could not be opened.'));
    request.onsuccess = () => { if (blocked) { request.result.close(); return; } request.result.onversionchange = () => request.result.close(); resolve(request.result); };
  });
  const transaction = async (scope: RevisionScope, inputId?: string) => {
    scopeSchema.parse(scope); if (inputId !== undefined) hash.parse(inputId);
    const db = await open(); return new Promise<unknown[]>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly'), store = tx.objectStore(storeName), request = inputId === undefined ? store.index('scope').getAll([scope.ownerId, scope.projectId], WHOLE_PROJECT_REVIEW_LIMITS.receiptsPerProject + 1) : store.get([scope.ownerId, scope.projectId, inputId, WHOLE_PROJECT_REVIEW_ENGINE]); let values: unknown[] = [];
      request.onsuccess = () => { values = inputId === undefined ? request.result : request.result ? [request.result] : []; };
      tx.oncomplete = () => { db.close(); resolve(values); }; tx.onabort = tx.onerror = () => { db.close(); reject(new Error('Saved whole-review results could not be read. Nothing was removed.')); };
    });
  };
  return {
    async get(scope: RevisionScope, inputId: string) { return (await transaction(scope, inputId))[0] || null; },
    async list(scope: RevisionScope) {
      const values = await transaction(scope); if (values.length > WHOLE_PROJECT_REVIEW_LIMITS.receiptsPerProject) throw new Error('The local whole-review limit was exceeded. No results were removed.');
      return values.map(value => { const header = receiptHeaderSchema.strip().parse(value); if (header.binding.ownerId !== scope.ownerId || header.binding.projectId !== scope.projectId) throw new Error('A whole-review record belongs to a different account or project.'); return header; });
    },
    async save(copy: ArchivedProjectRevision, raw: WholeProjectReceipt) {
      const receipt = await verifyWholeProjectReceipt(raw, copy);
      if (new TextEncoder().encode(JSON.stringify(receipt)).length > WHOLE_PROJECT_REVIEW_LIMITS.bytesPerReceipt) throw new Error('This whole-review result exceeds the local storage budget. Nothing was removed.');
      const db = await open();
      const stored = await new Promise<unknown>((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite'), store = tx.objectStore(storeName), request = store.get([receipt.binding.ownerId, receipt.binding.projectId, receipt.inputId, receipt.engineVersion]); let result: unknown = receipt, reason = 'The whole-review result could not be kept. Your manuscript is unchanged.';
        request.onsuccess = () => { if (request.result) { result = request.result; return; } const count = store.index('scope').count([receipt.binding.ownerId, receipt.binding.projectId]); count.onsuccess = () => { if (count.result >= WHOLE_PROJECT_REVIEW_LIMITS.receiptsPerProject) { reason = 'Whole-review storage is full. Earlier results have not been deleted.'; tx.abort(); return; } store.add(receipt); }; };
        tx.oncomplete = () => { db.close(); resolve(result); }; tx.onabort = tx.onerror = () => { db.close(); reject(new Error(reason)); };
      });
      return verifyWholeProjectReceipt(stored, copy);
    },
  };
}
export type WholeReviewHost = StudyJourneyHost & { store: ReturnType<typeof createWholeProjectReviewStore> };

async function readOwned(host: WholeReviewHost) {
  scopeSchema.parse({ ownerId: host.ownerId, projectId: host.projectId });
  const project = await host.readSaved({ ownerId: host.ownerId, projectId: host.projectId });
  if (!project || project.id !== host.projectId || project.userId !== host.ownerId) throw new Error('This saved project is unavailable in the current account.');
  return structuredClone(project);
}

export async function openWholeProjectReview(input: WholeReviewReference, host: WholeReviewHost) {
  const reference = wholeReviewReferenceSchema.parse(input);
  if (reference.projectId !== host.projectId) throw new Error('Open this saved check from its own project.');
  const latest = await readOwned(host), initial = await snapshotLegacyProject(latest, host.ownerId), scope = { ownerId: host.ownerId, projectId: host.projectId };
  const copy = await host.archive.get(scope, reference.inputId);
  if (!copy || copy.ownerId !== host.ownerId || copy.projectId !== host.projectId || copy.inputId !== reference.inputId) throw new Error('This saved review input is unavailable in the current account. No result was substituted.');
  const relationship = revisionRelationship(copy.snapshot, initial);
  if (relationship === 'unrelated') throw new Error('The saved input belongs to a different document.');
  const status = relationship === 'same' ? 'current' as const : relationship === 'different-rules' ? 'guide-changed' as const : 'earlier-draft' as const;
  const headers = await host.store.list(scope), raw = status !== 'guide-changed' ? await host.store.get(scope, reference.inputId) : null;
  const receipt = raw ? await verifyWholeProjectReceipt(raw, copy) : null;
  const checkerChanged = !receipt && headers.some(header => header.inputId === reference.inputId && header.engineVersion !== WHOLE_PROJECT_REVIEW_ENGINE);
  const finalProject = await readOwned(host);
  if (!sameRevision(initial.binding, (await snapshotLegacyProject(finalProject, host.ownerId)).binding)) throw new Error('The saved project changed while this check was opening. Reload the saved review; no text was replaced.');
  const project = originalProject(copy);
  return { reference, status, checkerChanged, receipt, savedAt: copy.snapshot.createdAt, project, latestProject: finalProject, text: status === 'guide-changed' ? '' : projectReviewText(project), history: headers.sort((a, b) => Date.parse(b.checkedAt) - Date.parse(a.checkedAt)) };
}
export type WholeProjectReviewView = Awaited<ReturnType<typeof openWholeProjectReview>>;

export async function reviewWholeProject(input: WholeReviewReference, host: WholeReviewHost) {
  const reference = wholeReviewReferenceSchema.parse(input), opened = await openWholeProjectReview(reference, host);
  if (opened.status !== 'current') throw new Error('This is an earlier saved version. Review the current saved version before starting a new check.');
  if (!opened.receipt) {
    const copy = await host.archive.get({ ownerId: host.ownerId, projectId: host.projectId }, reference.inputId);
    if (!copy) throw new Error('The saved review input is unavailable.');
    const prepared = await buildWholeProjectReceipt(copy);
    const current = await openWholeProjectReview(reference, host);
    if (current.status !== 'current') throw new Error('The report changed before the result could be stored. Nothing was replaced.');
    await host.store.save(copy, prepared);
  }
  return openWholeProjectReview(reference, host);
}

export async function reviewCurrentSavedProject(host: WholeReviewHost) {
  const current = await readOwned(host), expected = await snapshotLegacyProject(current, host.ownerId);
  const copy = await host.archive.capture({ ownerId: host.ownerId, projectId: host.projectId }, async () => {
    const latest = await readOwned(host);
    if (revisionRelationship(expected, await snapshotLegacyProject(latest, host.ownerId)) !== 'same') throw new Error('The project changed before the review input could be kept. Try the current saved version again.');
    return latest;
  }, { expectedUpdatedAt: current.updatedAt });
  return reviewWholeProject({ projectId: host.projectId, inputId: copy.inputId }, host);
}
