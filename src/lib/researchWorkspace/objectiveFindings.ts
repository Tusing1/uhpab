import { z } from 'zod';
import type { Project } from '@/types';
import { readResearchList } from '@/lib/researchFormulation';
import { recalculateWritingProgress, type WritingForm } from '@/lib/projectWritingFlow';
import { inspectActualStudyData } from './studyData';
import { snapshotLegacyProject } from './legacySnapshot';
import { revisionRelationship } from './revisionArchive';
import type { StudyJourneyHost } from './studyJourney';

export const OBJECTIVE_FINDINGS_POLICY = 'objective-findings-v1';
const hash = z.string().regex(/^[a-f0-9]{64}$/), id = z.string().min(1).max(200), timestamp = z.string().datetime({ offset: true });
const rowSchema = z.object({ label: z.string().trim().min(1).max(140), frequency: z.number().finite().int().min(0).max(10_000_000) }).strict();
const tableInputSchema = z.object({ objectiveKey: z.enum(['objective1', 'objective2', 'objective3']), title: z.string().trim().min(3).max(200), sourceReference: z.string().trim().min(3).max(300),
  responseMode: z.enum(['single', 'multiple']), denominator: z.number().finite().int().min(1).max(10_000_000), denominatorNote: z.string().trim().max(500), rows: z.array(rowSchema).min(2).max(30), confirmed: z.literal(true) }).strict();
export type ObjectiveTableInput = z.infer<typeof tableInputSchema>;
const tablePayloadSchema = z.object({ id: z.string().uuid(), ownerId: id, projectId: id, summaryHash: hash, objectiveText: z.string().min(1), input: tableInputSchema, savedAt: timestamp }).strict();
const tableSchema = tablePayloadSchema.extend({ integrityHash: hash }).strict();
export type ObjectiveTable = z.infer<typeof tableSchema>;
const publicationPayloadSchema = z.object({ ownerId: id, projectId: id, summaryHash: hash, tableHashes: z.array(z.object({ id: z.string().uuid(), hash }).strict()).min(1).max(20), objectives: z.array(z.string()).min(2).max(3), html: z.string().max(200_000), registerIds: z.array(z.string()).min(1).max(20), publishedAt: timestamp }).strict();
const publicationSchema = publicationPayloadSchema.extend({ integrityHash: hash }).strict();
const packageSchema = z.object({ schemaVersion: z.literal(1), ownerId: id, projectId: id, tables: z.array(tableSchema).max(20), publication: publicationSchema.optional() }).strict();
export type ObjectiveFindingsPackage = z.infer<typeof packageSchema>;
const digest = async (value: unknown) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value)))), byte => byte.toString(16).padStart(2, '0')).join('');
const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const values = (project: Project) => project.chapters.chapter4 && typeof project.chapters.chapter4 === 'object' && !Array.isArray(project.chapters.chapter4) ? project.chapters.chapter4 as Record<string, unknown> : {};

export function objectiveChoices(project: Project) {
  const one = project.chapters.chapter1;
  const manuscript = one && typeof one === 'object' && !Array.isArray(one) ? (one as Record<string, unknown>).specificObjectives : '';
  const items = typeof manuscript === 'string' ? readResearchList(manuscript) : [];
  const savedCount = project.chapters._objectiveCount;
  if (savedCount !== undefined && savedCount !== 2 && savedCount !== 3) throw new Error('Choose two or three objectives in the saved study settings before entering findings.');
  const count = savedCount === 2 ? 2 : 3;
  if (items.length !== count || new Set(items.map(item => item.toLowerCase())).size !== items.length) throw new Error(`Save ${count} distinct specific objectives in Chapter One before entering objective findings.`);
  const context = project.chapters._studyContext;
  const shared = context && typeof context === 'object' ? (context as Record<string, unknown>).objectives : '';
  if (typeof shared === 'string' && shared.trim() && JSON.stringify(readResearchList(shared)) !== JSON.stringify(items)) throw new Error('Shared objectives differ from Chapter One. Reconcile them before recording findings.');
  return items.map((text, index) => ({ key: `objective${index + 1}` as ObjectiveTableInput['objectiveKey'], text }));
}

async function readPackage(project: Project): Promise<ObjectiveFindingsPackage> {
  const raw = project.chapters._objectiveFindings;
  if (raw === undefined) return { schemaVersion: 1, ownerId: project.userId, projectId: project.id, tables: [] };
  const parsed = packageSchema.safeParse(raw);
  if (!parsed.success) throw new Error('Saved findings metadata could not be verified. Nothing has been replaced.');
  const data = parsed.data;
  if (data.ownerId !== project.userId || data.projectId !== project.id || new Set(data.tables.map(table => table.id)).size !== data.tables.length) throw new Error('Saved findings have a different scope or repeated identity. Nothing has been replaced.');
  for (const table of data.tables) {
    const { integrityHash, ...payload } = table;
    if (table.ownerId !== project.userId || table.projectId !== project.id || await digest(payload) !== integrityHash) throw new Error('A saved table failed its integrity check. Keep the original and reopen a preserved version.');
  }
  if (data.publication) { const { integrityHash, ...payload } = data.publication; if (payload.ownerId !== project.userId || payload.projectId !== project.id || await digest(payload) !== integrityHash) throw new Error('The published findings record could not be verified.'); }
  return data;
}

export function tableRows(table: Pick<ObjectiveTable, 'input'>) {
  return table.input.rows.map(row => ({ ...row, percentage: Number((row.frequency / table.input.denominator * 100).toFixed(1)) }));
}

export async function inspectObjectiveFindings(project: Project) {
  const data = await readPackage(project), summary = await inspectActualStudyData(project);
  let choices: ReturnType<typeof objectiveChoices> = [], requirement = '';
  try { choices = objectiveChoices(project); } catch (failure) { requirement = (failure as Error).message; }
  if (summary.status !== 'recorded') requirement = 'Record and confirm the current anonymized study summary before entering findings.';
  const tables = data.tables.map(table => ({ table, status: summary.status === 'recorded' && table.summaryHash === summary.record.integrityHash && choices.some(choice => choice.key === table.input.objectiveKey && choice.text === table.objectiveText) ? 'current' as const : 'earlier-input' as const }));
  const covered = new Set(tables.filter(item => item.status === 'current').map(item => item.table.input.objectiveKey)).size;
  return { data, choices, tables, requirement, covered, summary };
}

async function currentProject(displayed: Project, host: StudyJourneyHost) {
  if (displayed.type !== 'report' || displayed.id !== host.projectId || displayed.userId !== host.ownerId) throw new Error('Open these findings in the report owner account.');
  const expected = await snapshotLegacyProject(displayed, host.ownerId);
  const read = async () => {
    const saved = await host.readSaved({ ownerId: host.ownerId, projectId: host.projectId });
    if (!saved || revisionRelationship(expected, await snapshotLegacyProject(saved, host.ownerId)) !== 'same') throw new Error('The saved report changed. Your entries are still here; reopen the current report before saving.');
    return saved;
  };
  return { read, saved: await read() };
}

export async function saveObjectiveTable(displayed: Project, input: unknown, tableId: string | undefined, host: StudyJourneyHost, writer: (project: Project) => Promise<Project>) {
  const source = await currentProject(displayed, host), inspection = await inspectObjectiveFindings(source.saved);
  if (inspection.requirement || inspection.summary.status !== 'recorded') throw new Error(inspection.requirement);
  const parsed = tableInputSchema.safeParse(input);
  if (!parsed.success) throw new Error('Complete the objective, title, source, denominator and all category counts, then confirm the table. Counts must be whole numbers.');
  const checked = parsed.data, objective = inspection.choices.find(choice => choice.key === checked.objectiveKey)!;
  if (!objective) throw new Error('Select an objective from the saved report.');
  const total = checked.rows.reduce((sum, row) => sum + row.frequency, 0);
  if (checked.denominator > inspection.summary.record.input.completed) throw new Error('The table denominator cannot exceed the completed responses in the study summary.');
  if (checked.denominator < inspection.summary.record.input.completed && checked.denominatorNote.length < 10) throw new Error('Explain why this table uses fewer respondents than the completed study responses.');
  if (new Set(checked.rows.map(row => row.label.toLowerCase())).size !== checked.rows.length) throw new Error('Category labels must be distinct.');
  if (checked.rows.some(row => row.frequency > checked.denominator)) throw new Error('A category count cannot exceed the respondent denominator.');
  if (checked.responseMode === 'single' && total !== checked.denominator) throw new Error('For one answer per respondent, category counts must add up to the denominator.');
  if (total < 1) throw new Error('Enter at least one observed response.');
  if (tableId && !inspection.data.tables.some(table => table.id === tableId)) throw new Error('The selected table is unavailable. No replacement was made.');
  if (!tableId && inspection.data.tables.length >= 20) throw new Error('This local findings workspace has reached its table limit. Earlier tables have not been deleted.');
  const payload = tablePayloadSchema.parse({ id: tableId || crypto.randomUUID(), ownerId: host.ownerId, projectId: host.projectId, summaryHash: inspection.summary.record.integrityHash, objectiveText: objective.text, input: checked, savedAt: new Date().toISOString() });
  const record: ObjectiveTable = { ...payload, integrityHash: await digest(payload) };
  await host.archive.capture({ ownerId: host.ownerId, projectId: host.projectId }, source.read, { expectedUpdatedAt: displayed.updatedAt });
  const latest = await source.read(), data = { ...inspection.data, tables: tableId ? inspection.data.tables.map(table => table.id === tableId ? record : table) : [...inspection.data.tables, record] };
  const saved = await writer({ ...latest, chapters: { ...latest.chapters, _objectiveFindings: data } });
  const after = await inspectObjectiveFindings(saved);
  if (saved.id !== latest.id || saved.userId !== latest.userId || saved.updatedAt === latest.updatedAt || !after.tables.some(item => item.status === 'current' && item.table.integrityHash === record.integrityHash)) throw new Error('The findings table save could not be confirmed. Keep your entries and reopen the saved report.');
  return saved;
}

function renderTables(tables: ObjectiveTable[], choices: ReturnType<typeof objectiveChoices>, numbers: string[]) {
  return choices.map(choice => {
    const selected = tables.map((table, index) => ({ table, number: numbers[index] })).filter(item => item.table.input.objectiveKey === choice.key);
    if (!selected.length) return '';
    return `<h3>${escape(choice.text)}</h3>` + selected.map(({ table, number }) => {
      const rows = tableRows(table), total = rows.reduce((sum, row) => sum + row.frequency, 0), percent = Number((total / table.input.denominator * 100).toFixed(1));
      const narrative = rows.map(row => `${row.label}: ${row.frequency}/${table.input.denominator} (${row.percentage}%).`).join(' ');
      return `<p><strong>${escape(number)}: ${escape(table.input.title)}</strong></p><table><thead><tr><th>Category</th><th>Count (n)</th><th>Percent (%)</th></tr></thead><tbody>${rows.map(row => `<tr><td>${escape(row.label)}</td><td>${row.frequency}</td><td>${row.percentage}%</td></tr>`).join('')}<tr><td>${table.input.responseMode === 'single' ? 'Total respondents' : 'Total selections'}</td><td>${total}</td><td>${percent}%</td></tr></tbody></table><p>Respondent denominator: ${table.input.denominator}. ${table.input.responseMode === 'multiple' ? 'Multiple responses were allowed; percentages may exceed 100% in total. ' : 'One answer per respondent. '}${escape(table.input.denominatorNote)} Percentages rounded to one decimal place.</p><p>Source: ${escape(table.input.sourceReference)}</p><p>${escape(narrative)}</p>`;
    }).join('');
  }).join('');
}

export async function prepareFindingsPublication(displayed: Project, host: StudyJourneyHost) {
  const source = await currentProject(displayed, host), inspection = await inspectObjectiveFindings(source.saved);
  if (inspection.requirement || inspection.summary.status !== 'recorded') throw new Error(inspection.requirement);
  const tables = inspection.tables.filter(item => item.status === 'current').map(item => item.table);
  if (!tables.length) throw new Error('Save a table for the current study summary before previewing report findings.');
  const originalRegister = source.saved.chapters._tableFigureRegister;
  if (originalRegister !== undefined && !Array.isArray(originalRegister)) throw new Error('The saved table register is invalid. Nothing has been replaced.');
  const priorIds = inspection.data.publication?.registerIds || [];
  const register = ((originalRegister || []) as unknown[]).filter(item => !(item && typeof item === 'object' && (item as Record<string, unknown>).managedBy === OBJECTIVE_FINDINGS_POLICY && priorIds.includes(String((item as Record<string, unknown>).id))));
  const used = register.flatMap(item => item && typeof item === 'object' && typeof (item as Record<string, unknown>).number === 'string' ? [String((item as Record<string, unknown>).number)] : []);
  if (new Set(used).size !== used.length) throw new Error('The existing table register contains repeated numbers. Resolve them before publishing findings.');
  const max = Math.max(0, ...used.map(number => /^Table 4\.(\d+)$/.exec(number)).filter(Boolean).map(match => Number(match![1])));
  if (!Number.isSafeInteger(max) || max > 10_000) throw new Error('The existing table numbers are outside the supported local range.');
  const numbers = tables.map((_, index) => `Table 4.${max + index + 1}`), registerIds = tables.map(table => `objective-table:${table.id}`);
  const managed = tables.map((table, index) => ({ id: registerIds[index], managedBy: OBJECTIVE_FINDINGS_POLICY, type: 'Table', number: numbers[index], title: table.input.title, objectiveKey: table.input.objectiveKey, rows: tableRows(table), total: table.input.denominator, responseMode: table.input.responseMode, note: `Source: ${table.input.sourceReference}` }));
  const copy = await host.archive.capture({ ownerId: host.ownerId, projectId: host.projectId }, source.read, { expectedUpdatedAt: displayed.updatedAt });
  const payload = { ownerId: host.ownerId, projectId: host.projectId, inputId: copy.inputId, beforeHtml: typeof values(source.saved).objectiveFindings === 'string' ? String(values(source.saved).objectiveFindings) : '', afterHtml: renderTables(tables, inspection.choices, numbers), summaryHash: inspection.summary.record.integrityHash,
    tableHashes: tables.map(table => ({ id: table.id, hash: table.integrityHash })), objectives: inspection.choices.map(choice => choice.text), register: [...register, ...managed], registerIds, covered: inspection.covered, totalObjectives: inspection.choices.length, earlierTables: inspection.tables.length - tables.length };
  return Object.freeze({ ...payload, proposalHash: await digest(payload) });
}
export type PreparedFindingsPublication = Awaited<ReturnType<typeof prepareFindingsPublication>>;

export async function applyFindingsPublication(proposal: PreparedFindingsPublication, confirmedHash: string, host: StudyJourneyHost, writer: (project: Project) => Promise<Project>) {
  if (!confirmedHash || confirmedHash !== proposal.proposalHash || proposal.ownerId !== host.ownerId || proposal.projectId !== host.projectId) throw new Error('The findings preview changed. Preview and confirm it again.');
  const latest = await host.readSaved({ ownerId: host.ownerId, projectId: host.projectId });
  if (!latest) throw new Error('The saved report is no longer available.');
  const fresh = await prepareFindingsPublication(latest, host);
  if (fresh.proposalHash !== confirmedHash) throw new Error('The saved report or table data changed after preview. Nothing was applied.');
  const data = await readPackage(latest), payload = publicationPayloadSchema.parse({ ownerId: host.ownerId, projectId: host.projectId, summaryHash: fresh.summaryHash, tableHashes: fresh.tableHashes, objectives: fresh.objectives, html: fresh.afterHtml, registerIds: fresh.registerIds, publishedAt: new Date().toISOString() });
  const reviews = latest.chapters._sectionReviews;
  if (reviews !== undefined && (!reviews || typeof reviews !== 'object' || Array.isArray(reviews))) throw new Error('The section checklist is invalid. Nothing was applied.');
  const sectionReviews = { ...(reviews as Record<string, string> || {}) }; delete sectionReviews['chapter4.objectiveFindings'];
  const chapters = { ...latest.chapters, chapter4: { ...values(latest), objectiveFindings: fresh.afterHtml }, _tableFigureRegister: fresh.register, _sectionReviews: sectionReviews, _objectiveFindings: { ...data, publication: { ...payload, integrityHash: await digest(payload) } } };
  const chapter4 = recalculateWritingProgress({ title: latest.title, chapters: chapters as WritingForm['chapters'], progress: { ...latest.progress } }, 'report').progress.chapter4;
  const saved = await writer({ ...latest, chapters, progress: { ...latest.progress, chapter4 } });
  if (saved.id !== latest.id || saved.userId !== latest.userId || saved.updatedAt === latest.updatedAt || (await inspectFindingsPublication(saved)).status !== 'current') throw new Error('The findings save could not be confirmed. Keep the preview and reopen the saved report.');
  return saved;
}

export async function inspectFindingsPublication(project: Project) {
  const inspection = await inspectObjectiveFindings(project), publication = inspection.data.publication;
  if (!publication) return { status: 'missing' as const, inspection };
  const current = inspection.tables.filter(item => item.status === 'current').map(item => item.table);
  const registered = Array.isArray(project.chapters._tableFigureRegister) ? project.chapters._tableFigureRegister : [];
  const managed = current.map(table => registered.filter(item => item && typeof item === 'object' && (item as Record<string, unknown>).id === `objective-table:${table.id}`));
  const validRegister = managed.every((items, index) => {
    if (items.length !== 1) return false;
    const entry = items[0] as Record<string, unknown>, table = current[index];
    return entry.managedBy === OBJECTIVE_FINDINGS_POLICY && entry.type === 'Table' && typeof entry.number === 'string' && /^Table 4\.\d+$/.test(entry.number) && entry.title === table.input.title && entry.objectiveKey === table.input.objectiveKey &&
      entry.total === table.input.denominator && entry.responseMode === table.input.responseMode && entry.note === `Source: ${table.input.sourceReference}` && JSON.stringify(entry.rows) === JSON.stringify(tableRows(table));
  });
  const numbers = validRegister ? managed.map(items => String((items[0] as Record<string, unknown>).number)) : [];
  const expectedIds = current.map(table => `objective-table:${table.id}`);
  const matches = !inspection.requirement && inspection.summary.status === 'recorded' && publication.summaryHash === inspection.summary.record.integrityHash && publication.html === values(project).objectiveFindings &&
    JSON.stringify(publication.objectives) === JSON.stringify(inspection.choices.map(choice => choice.text)) && JSON.stringify(publication.tableHashes) === JSON.stringify(current.map(table => ({ id: table.id, hash: table.integrityHash }))) &&
    JSON.stringify(publication.registerIds) === JSON.stringify(expectedIds) && validRegister && new Set(numbers).size === numbers.length && numbers.every(number => registered.filter(item => item && typeof item === 'object' && (item as Record<string, unknown>).number === number).length === 1) && renderTables(current, inspection.choices, numbers) === publication.html;
  return { status: matches ? 'current' as const : 'changed' as const, inspection };
}

export async function findingsDraftEvidence(project: Project, complete: boolean) {
  const inspection = await inspectObjectiveFindings(project), current = inspection.tables.filter(item => item.status === 'current');
  if (inspection.requirement || !current.length) throw new Error(inspection.requirement || 'Save current objective tables before drafting from them.');
  if (complete && inspection.covered !== inspection.choices.length) throw new Error('Record findings tables for every saved objective before drafting discussion or an abstract from these results.');
  if (complete && (await inspectFindingsPublication(project)).status !== 'current') throw new Error('Preview and confirm the current objective findings before drafting discussion or an abstract from these results.');
  return current.map(({ table }) => ({ objective: table.objectiveText, title: table.input.title, source: table.input.sourceReference, responseMode: table.input.responseMode, denominator: table.input.denominator, denominatorNote: table.input.denominatorNote, rows: tableRows(table) }));
}
