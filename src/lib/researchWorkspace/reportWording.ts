import { z } from 'zod';
import type { Project } from '@/types';
import { humanizeResearchText } from '@/lib/humanReviewEngine';
import { extractResearchCitations, parseResearchReferences } from '@/lib/researchCitations';
import { recalculateWritingProgress, type WritingForm } from '@/lib/projectWritingFlow';
import { stripHtmlWithBreaks } from '@/lib/uhpabWritingEngine';
import { findingsDraftEvidence, inspectFindingsPublication } from './objectiveFindings';
import { snapshotLegacyProject } from './legacySnapshot';
import { revisionRelationship } from './revisionArchive';
import { resolveSavedSection, type SavedSectionReference } from './sectionHandoff';
import { applySectionCorrection, prepareSectionCorrection } from './sectionCorrection';
import { SECTION_REVIEW_LIMITS } from './sectionReview';
import { sameRevision } from './contracts';
import type { StudyJourneyHost } from './studyJourney';

export const REPORT_WORDING_ENGINE = 'report-wording-1';
export const reportWordingComponents = [{ id: 'discussionOfFindings', label: 'Discussion of findings' }, { id: 'conclusions', label: 'Conclusions' }] as const;
const componentSchema = z.enum(['discussionOfFindings', 'conclusions']);
export type ReportWordingComponent = z.infer<typeof componentSchema>;
const hash = z.string().regex(/^[a-f0-9]{64}$/), id = z.string().min(1).max(200);
const receiptPayloadSchema = z.object({ engineVersion: z.literal(REPORT_WORDING_ENGINE), ownerId: id, projectId: id, component: componentSchema, inputId: hash, evidenceHash: hash, beforeTextHash: hash, afterHtmlHash: hash, protectedParagraphs: z.number().int().min(0), savedAt: z.string().datetime({ offset: true }) }).strict();
const receiptSchema = receiptPayloadSchema.extend({ integrityHash: hash }).strict();
const recordsSchema = z.object({ schemaVersion: z.literal(1), ownerId: id, projectId: id, discussionOfFindings: receiptSchema.optional(), conclusions: receiptSchema.optional() }).strict();
const digest = async (value: unknown) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value)))), byte => byte.toString(16).padStart(2, '0')).join('');
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const textAt = (project: Project, chapter: string, component: string) => typeof record(project.chapters[chapter])[component] === 'string' ? String(record(project.chapters[chapter])[component]) : '';
const paragraphs = (value: string) => value.replace(/\r\n?/g, '\n').trim().split(/\n\s*\n/).filter(Boolean);

async function readReceipts(project: Project) {
  const value = project.chapters._reportWordingCorrections;
  if (value === undefined) return { schemaVersion: 1 as const, ownerId: project.userId, projectId: project.id } as z.infer<typeof recordsSchema>;
  const parsed = recordsSchema.safeParse(value);
  if (!parsed.success || parsed.data.ownerId !== project.userId || parsed.data.projectId !== project.id) throw new Error('Saved wording details could not be verified. Earlier text and records have not been replaced.');
  for (const { id: component } of reportWordingComponents) {
    const receipt = parsed.data[component]; if (!receipt) continue;
    const { integrityHash, ...payload } = receipt;
    if (payload.ownerId !== project.userId || payload.projectId !== project.id || payload.component !== component || await digest(payload) !== integrityHash) throw new Error('A saved wording record failed its scope or integrity check. Nothing has been replaced.');
  }
  return parsed.data;
}

export async function reportWordingEvidence(project: Project) {
  if (project.type !== 'report') throw new Error('Open discussion corrections in a research report.');
  const tables = await findingsDraftEvidence(project, true), findings = await inspectFindingsPublication(project);
  const references = record(project.chapters.references), items = Array.isArray(references.items) ? references.items : [];
  const referenceText = [references.content, ...items.map(item => record(item).reference)].filter((value): value is string => typeof value === 'string').map(stripHtmlWithBreaks).join('\n\n').trim();
  const literatureText = Object.values(record(project.chapters.chapter2)).filter((value): value is string => typeof value === 'string').map(stripHtmlWithBreaks).join('\n\n').trim();
  const sources = Array.isArray(project.chapters._sourcesLibrary) ? project.chapters._sourcesLibrary.map(source => record(source)) : [];
  const sourceText = sources.map(source => ['title', 'authors', 'year', 'citationText', 'apaReference', 'url', 'notes'].flatMap(key => typeof source[key] === 'string' && source[key] ? [String(source[key])] : []).join('\n')).join('\n\n').trim();
  const literals = sources.flatMap(source => ['title', 'authors', 'citationText', 'url'].flatMap(key => typeof source[key] === 'string' && String(source[key]).trim().length >= 3 ? [String(source[key]).trim()] : []));
  if ([referenceText, literatureText, sourceText].some(text => text.length > SECTION_REVIEW_LIMITS.characters)) throw new Error('Saved source context exceeds this local wording budget. No material was shortened or replaced.');
  const evidenceHash = await digest([project.id, project.userId, project.title, findings.inspection.data.publication?.integrityHash, project.chapters.chapter1, project.chapters.chapter2, project.chapters.chapter3, project.chapters.references, project.chapters._sourcesLibrary || null]);
  return { tables, referenceText, literatureText, sourceText, literals, evidenceHash };
}
export type ReportWordingEvidence = Awaited<ReturnType<typeof reportWordingEvidence>>;

// Lock complete paragraphs, not just a numeric bag, so categories cannot trade values.
const sensitive = /\p{N}|\([^()\n]+\)|\[[^\]\n]+\]|https?:\/\/|\b(?:no|not|never|without|none|all|half|majority|minority|more|less|higher|lower|most|few|many|some|one|two|three|four|five|six|seven|eight|nine|ten|hundred|thousand|percent(?:age)?s?|proportions?|increas\w*|decreas\w*|associat\w*|correlat\w*|caus\w*|significan\w*|prov(?:e[sd]?|en)|risk|odds|predict\w*)\b/iu;
const protectedParagraph = (text: string, literals: string[]) => sensitive.test(text) || literals.some(literal => text.toLocaleLowerCase('en').includes(literal.toLocaleLowerCase('en')));

export function assessReportWording(before: string, after: string, evidence: Pick<ReportWordingEvidence, 'literals' | 'referenceText'>) {
  if (!after.trim() || after.length > SECTION_REVIEW_LIMITS.characters) throw new Error('Enter a nonempty correction within the local section budget. Nothing has been shortened.');
  const original = paragraphs(before), replacement = paragraphs(after);
  const locked = original.filter(text => protectedParagraph(text, evidence.literals));
  const candidate = replacement.filter(text => protectedParagraph(text, evidence.literals));
  const allowed = JSON.stringify(locked) === JSON.stringify(candidate);
  const referenceKeys = new Set(parseResearchReferences(evidence.referenceText).map(reference => reference.key).filter(Boolean));
  const unmatched = extractResearchCitations(before).filter(citation => !referenceKeys.has(citation.key));
  const warnings = ['This local wording check does not verify the accuracy of figures, claims or source support. Compare the saved evidence and obtain supervisor review.'];
  if (locked.length) warnings.push(`${locked.length} paragraphs containing numbers, citations or research claims are protected. Their wording and order must stay exactly as saved.`);
  if (unmatched.length) warnings.push(`These author-year citations were not aligned to a listed reference: ${unmatched.map(citation => citation.text).join('; ')}. Preserving them is not source verification.`);
  return { allowed, protectedParagraphs: locked.length, warnings, blockedReason: allowed ? '' : 'A figure, citation, named source, quantitative description or claim-bearing paragraph changed or was added. Keep those paragraphs exactly as saved. Correct facts or sources in the report editor first, then reopen this wording review.' };
}

export function suggestReportWording(before: string, evidence: Pick<ReportWordingEvidence, 'literals' | 'referenceText'>) {
  if (!before.trim() || before.length > SECTION_REVIEW_LIMITS.characters) throw new Error('Write and save this section before requesting local wording suggestions.');
  const changes: ReturnType<typeof humanizeResearchText>['changes'] = [];
  const revised = paragraphs(before).map(text => {
    if (protectedParagraph(text, evidence.literals)) return text;
    const result = humanizeResearchText(text);
    if (!assessReportWording(text, result.revisedText, evidence).allowed) return text;
    changes.push(...result.changes); return result.revisedText;
  }).join('\n\n');
  const checks = assessReportWording(before, revised, evidence);
  return { text: checks.allowed ? revised : before, changes: checks.allowed ? changes : [], checks };
}

async function currentReport(displayed: Project, host: StudyJourneyHost) {
  if (displayed.type !== 'report' || displayed.id !== host.projectId || displayed.userId !== host.ownerId) throw new Error('Open this report in its owner account before reviewing discussion wording.');
  const expected = await snapshotLegacyProject(displayed, host.ownerId);
  const read = async () => {
    const saved = await host.readSaved({ ownerId: host.ownerId, projectId: host.projectId });
    if (!saved || saved.id !== host.projectId || saved.userId !== host.ownerId || revisionRelationship(expected, await snapshotLegacyProject(saved, host.ownerId)) !== 'same') throw new Error('The saved report changed. Keep your correction and reopen the current report before saving.');
    return saved;
  };
  return { read, saved: await read() };
}

export async function inspectReportWording(project: Project) {
  const receipts = await readReceipts(project);
  let evidence: ReportWordingEvidence | null = null, requirement = '';
  try { evidence = await reportWordingEvidence(project); } catch (failure) { requirement = failure instanceof Error && failure.name !== 'ZodError' ? failure.message : 'Saved findings could not be verified.'; }
  const sections = await Promise.all(reportWordingComponents.map(async component => {
    const html = textAt(project, 'chapter5', component.id), text = stripHtmlWithBreaks(html), receipt = receipts[component.id];
    return { ...component, text, status: !receipt ? 'not-recorded' as const : evidence && receipt.evidenceHash === evidence.evidenceHash && receipt.afterHtmlHash === await digest(html) ? 'current' as const : 'changed' as const };
  }));
  return { evidence, requirement, sections };
}

export async function openReportWording(displayed: Project, component: ReportWordingComponent, host: StudyJourneyHost) {
  component = componentSchema.parse(component);
  const source = await currentReport(displayed, host), inspection = await inspectReportWording(source.saved);
  if (!inspection.evidence) throw new Error(inspection.requirement);
  const selected = inspection.sections.find(section => section.id === component)!;
  if (!selected.text) return { inspection, selected, source: null };
  if (selected.text.length > SECTION_REVIEW_LIMITS.characters) throw new Error('This saved section exceeds the local wording budget. No text was shortened.');
  const copy = await host.archive.capture({ ownerId: host.ownerId, projectId: host.projectId }, source.read, { expectedUpdatedAt: displayed.updatedAt });
  const resolved = await resolveSavedSection({ projectId: host.projectId, inputId: copy.inputId, sectionId: 'chapter5', componentId: component, purpose: 'improve' }, host.ownerId, host.archive, source.read);
  return { inspection, selected, source: resolved };
}

export async function previewReportWording(reference: SavedSectionReference, replacement: string, host: StudyJourneyHost) {
  if (reference.projectId !== host.projectId || reference.sectionId !== 'chapter5' || !componentSchema.safeParse(reference.componentId).success || reference.purpose !== 'improve') throw new Error('Choose discussion or conclusions from this report before previewing a correction.');
  const source = await resolveSavedSection(reference, host.ownerId, host.archive, host.readSaved);
  if (source.status !== 'current') throw new Error('The saved report changed. Keep your correction and reopen the current report.');
  const latest = await host.readSaved({ ownerId: host.ownerId, projectId: host.projectId });
  if (!latest || latest.id !== host.projectId || latest.userId !== host.ownerId || !sameRevision(source.binding, (await snapshotLegacyProject(latest, host.ownerId)).binding)) throw new Error('The saved report changed while checking evidence. Nothing was applied.');
  const evidence = await reportWordingEvidence(latest), checks = assessReportWording(source.text, replacement, evidence);
  if (!checks.allowed) throw new Error(checks.blockedReason);
  await readReceipts(latest);
  const correction = await prepareSectionCorrection(reference, replacement, host);
  const payload = { engineVersion: REPORT_WORDING_ENGINE, correction, evidenceHash: evidence.evidenceHash, checks };
  return Object.freeze({ ...payload, confirmationHash: await digest(payload) });
}
export type PreparedReportWording = Awaited<ReturnType<typeof previewReportWording>>;

export async function saveReportWording(plan: PreparedReportWording, confirmedHash: string, host: StudyJourneyHost, writer: (project: Project) => Promise<Project>) {
  if (!confirmedHash || confirmedHash !== plan.confirmationHash) throw new Error('Preview and confirm the exact wording correction again.');
  const fresh = await previewReportWording(plan.correction.reference, plan.correction.afterText, host);
  if (fresh.confirmationHash !== confirmedHash) throw new Error('The report, findings or correction changed after preview. Nothing was saved.');
  const component = componentSchema.parse(fresh.correction.reference.componentId);
  const saved = await applySectionCorrection(fresh.correction, fresh.correction.proposalHash, host, async next => {
    const records = await readReceipts(next), reviews = next.chapters._sectionReviews;
    if (reviews !== undefined && (!reviews || typeof reviews !== 'object' || Array.isArray(reviews))) throw new Error('The section checklist is invalid. No correction was saved.');
    const payload = receiptPayloadSchema.parse({ engineVersion: REPORT_WORDING_ENGINE, ownerId: host.ownerId, projectId: host.projectId, component, inputId: fresh.correction.reference.inputId, evidenceHash: fresh.evidenceHash, beforeTextHash: await digest(fresh.correction.beforeText), afterHtmlHash: await digest(fresh.correction.afterHtml), protectedParagraphs: fresh.checks.protectedParagraphs, savedAt: new Date().toISOString() });
    const sectionReviews = { ...(reviews as Record<string, string> || {}) }; delete sectionReviews[`chapter5.${component}`];
    const chapters = { ...next.chapters, _sectionReviews: sectionReviews, _reportWordingCorrections: { ...records, [component]: { ...payload, integrityHash: await digest(payload) } } };
    const chapter5 = recalculateWritingProgress({ title: next.title, chapters: chapters as WritingForm['chapters'], progress: next.progress }, 'report').progress.chapter5;
    return writer({ ...next, chapters, progress: { ...next.progress, chapter5 } });
  });
  if ((await inspectReportWording(saved)).sections.find(section => section.id === component)?.status !== 'current') throw new Error('The wording save could not be confirmed. Keep your correction and reopen the saved report.');
  return saved;
}
