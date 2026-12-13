import { z } from 'zod';
import type { Project } from '@/types';
import { projectFromDatabase } from '@/lib/projectPersistence';
import { improveResearchContent } from '@/lib/contentImprovementEngine';
import { stripHtmlWithBreaks } from '@/lib/uhpabWritingEngine';
import { recalculateWritingProgress, type WritingForm } from '@/lib/projectWritingFlow';
import { savedSectionReferenceSchema, savedSectionReferenceFromSearch, resolveSavedSection, type SavedSectionReference } from './sectionHandoff';
import { assessReportWording, suggestReportWording } from './reportWording';
import { prepareSectionCorrection, applySectionCorrection } from './sectionCorrection';
import { snapshotLegacyProject } from './legacySnapshot';
import { sameRevision } from './contracts';
import type { OverviewHost } from './projectOverviewHistory';

export const SAVED_WRITING_TOOL_ENGINE = 'saved-writing-tool-1';
const toolSchema = z.enum(['content-improvement', 'humanizer']);
export type SavedWritingTool = z.infer<typeof toolSchema>;
const object = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const digest = async (value: unknown) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value)))), byte => byte.toString(16).padStart(2, '0')).join('');

export function savedWritingToolReference(search: string) {
  const reference = savedSectionReferenceFromSearch(search);
  if (!/^[A-Za-z0-9_-]+$/.test(reference.projectId) || reference.purpose !== 'improve') throw new Error('Reopen this writing tool from a saved section review.');
  return reference;
}
export function savedWritingToolHref(tool: SavedWritingTool, input: SavedSectionReference) {
  toolSchema.parse(tool);
  const reference = savedWritingToolReference(`?${new URLSearchParams(savedSectionReferenceSchema.parse(input))}`);
  return `/${tool}?${new URLSearchParams(reference)}`;
}

async function readOwned(host: OverviewHost) {
  const project = await host.readSaved({ ownerId: host.ownerId, projectId: host.projectId });
  if (!host.ownerId?.trim() || !project || project.userId !== host.ownerId || project.id !== host.projectId) throw new Error('This saved project is unavailable in the current account.');
  return structuredClone(project);
}
function evidence(project: Project) {
  const references = object(project.chapters.references), sources = Array.isArray(project.chapters._sourcesLibrary) ? project.chapters._sourcesLibrary.map(object) : [];
  return {
    referenceText: [references.content, ...(Array.isArray(references.items) ? references.items.map(item => object(item).reference) : [])].filter((v): v is string => typeof v === 'string').map(stripHtmlWithBreaks).join('\n\n'),
    literals: [project.title, ...sources.flatMap(source => ['title', 'authors', 'citationText', 'url'].map(key => source[key]))].filter((value): value is string => typeof value === 'string' && value.trim().length >= 3),
  };
}
function restrictedSection(project: Project, reference: SavedSectionReference, html: string) {
  if (reference.sectionId === 'references') return 'Edit references in the project source editor; this wording tool does not replace reference entries.';
  if (reference.sectionId === 'preliminaryPages' || reference.sectionId === 'appendices') return 'Edit preliminary pages and appendices in their project section; this wording tool does not replace approvals or attachment structure.';
  if (/<(?:table|img|figure)\b/i.test(html) || project.type === 'report' && reference.sectionId === 'chapter4') return 'Use the findings or project editor for tables, images and results. This wording tool does not replace them with plain text.';
  if (project.type === 'report' && reference.sectionId === 'chapter5') return 'Use the report editor, or the discussion and conclusion workspace where current objective findings are checked before wording changes.';
  return '';
}

export async function openSavedWritingTool(input: unknown, tool: SavedWritingTool, host: OverviewHost) {
  toolSchema.parse(tool); const reference = savedWritingToolReference(`?${new URLSearchParams(savedSectionReferenceSchema.parse(input))}`);
  if (reference.projectId !== host.projectId || reference.purpose !== 'improve') throw new Error('Open this writing tool from its own saved section review.');
  const initial = await readOwned(host), initialSnapshot = await snapshotLegacyProject(initial, host.ownerId);
  const source = await resolveSavedSection(reference, host.ownerId, host.archive, host.readSaved), review = await host.reviews.get(source);
  if (!review) throw new Error('Review this saved section in project history before opening its writing tools. No other text was substituted.');
  const copy = await host.archive.get({ ownerId: host.ownerId, projectId: host.projectId }, reference.inputId);
  if (!copy) throw new Error('The original saved input is unavailable. No current draft was substituted.');
  const project = projectFromDatabase(copy.snapshot.original as unknown as Parameters<typeof projectFromDatabase>[0]);
  const latest = await readOwned(host);
  if (!sameRevision(initialSnapshot.binding, (await snapshotLegacyProject(latest, host.ownerId)).binding)) throw new Error('The saved project changed while opening the writing tool. Keep your correction and check saved status again.');
  const context = evidence(project), checks = assessReportWording(source.text, source.text, context);
  return { tool, source, review, project, context, checks, restriction: restrictedSection(project, reference, source.originalHtml) };
}
export type SavedWritingToolView = Awaited<ReturnType<typeof openSavedWritingTool>>;

const editable = (view: SavedWritingToolView) => {
  if (view.source.status !== 'current') throw new Error('This section belongs to an earlier saved version. Your working text has been kept. Open and review the current version before saving.');
  if (view.restriction) throw new Error(view.restriction);
};
export async function suggestSavedWritingTool(reference: SavedSectionReference, tool: SavedWritingTool, host: OverviewHost) {
  const view = await openSavedWritingTool(reference, tool, host); editable(view);
  if (tool === 'humanizer') return { text: suggestReportWording(view.source.text, view.context).text };
  const text = view.source.text.split(/\n\s*\n/).map(paragraph => {
    if (assessReportWording(paragraph, paragraph, view.context).protectedParagraphs) return paragraph;
    const candidate = improveResearchContent(paragraph).improvedText;
    return assessReportWording(paragraph, candidate, view.context).allowed ? candidate : paragraph;
  }).join('\n\n');
  if (!assessReportWording(view.source.text, text, view.context).allowed) throw new Error('No protected-wording suggestion could be confirmed. Keep the original.');
  return { text };
}
export async function previewSavedWritingTool(reference: SavedSectionReference, tool: SavedWritingTool, replacement: string, host: OverviewHost) {
  const view = await openSavedWritingTool(reference, tool, host); editable(view);
  const checks = assessReportWording(view.source.text, replacement, view.context);
  if (!checks.allowed) throw new Error(checks.blockedReason);
  const correction = await prepareSectionCorrection(reference, replacement, host);
  const payload = { engineVersion: SAVED_WRITING_TOOL_ENGINE, tool, correction, reviewCreatedAt: view.review.createdAt, checks };
  return Object.freeze({ ...payload, confirmationHash: await digest(payload) });
}
export type PreparedSavedWritingTool = Awaited<ReturnType<typeof previewSavedWritingTool>>;

export async function saveSavedWritingTool(plan: PreparedSavedWritingTool, confirmationHash: string, host: OverviewHost, writer: (project: Project) => Promise<Project>) {
  if (!confirmationHash || confirmationHash !== plan.confirmationHash || plan.engineVersion !== SAVED_WRITING_TOOL_ENGINE) throw new Error('Preview and confirm the exact correction again.');
  const fresh = await previewSavedWritingTool(plan.correction.reference, plan.tool, plan.correction.afterText, host);
  if (fresh.confirmationHash !== confirmationHash) throw new Error('The saved input, tool or correction changed after preview. Nothing was replaced.');
  return applySectionCorrection(fresh.correction, fresh.correction.proposalHash, host, async next => {
    const reviews = next.chapters._sectionReviews;
    if (reviews !== undefined && (!reviews || typeof reviews !== 'object' || Array.isArray(reviews))) throw new Error('The saved section checklist is invalid. No correction was saved.');
    const { sectionId, componentId } = fresh.correction.reference, checklist = { ...(reviews as Record<string, string> || {}) };
    delete checklist[`${sectionId}.${componentId}`];
    const chapters = { ...next.chapters, _sectionReviews: checklist };
    const progress = recalculateWritingProgress({ title: next.title, chapters: chapters as WritingForm['chapters'], progress: next.progress }, next.type).progress;
    return writer({ ...next, chapters, progress: { ...next.progress, [sectionId]: progress[sectionId] } });
  });
}
