import { z } from 'zod';
import type { Project } from '@/types';
import { curriculumPackSchema, sameRevision, type CurriculumPack } from './contracts';
import { regionalDiplomaPack } from './curriculumPacks';
import { snapshotLegacyProject } from './legacySnapshot';
import { revisionRelationship, type ArchivedProjectRevision, type RevisionScope, type SavedProjectReader } from './revisionArchive';
import { sectionFromArchivedInput, type SavedSectionReference } from './sectionHandoff';
import { SECTION_REVIEW_ENGINE, type createSectionReviewStore } from './sectionReview';
import { WHOLE_PROJECT_REVIEW_ENGINE, verifyWholeProjectReceipt, type WholeReviewReference, type WholeProjectReceipt, type createWholeProjectReviewStore } from './wholeProjectReview';
import { SAVED_SOURCE_USE_ENGINE, verifySavedSourceUseReceipt, type SavedSourceUseReceipt, type createSavedSourceUseStore } from './savedSourceUse';

type Archive = { list(scope: RevisionScope): Promise<ArchivedProjectRevision[]> };
type Reviews = Pick<ReturnType<typeof createSectionReviewStore>, 'list' | 'get'>;
type WholeReviews = Pick<ReturnType<typeof createWholeProjectReviewStore>, 'list' | 'get'>;
type SourceReviews = Pick<ReturnType<typeof createSavedSourceUseStore>, 'list' | 'get'>;
export type HistoryReviewStatus = 'current' | 'earlier-draft' | 'guide-changed' | 'checker-changed' | 'original-unavailable';
export type HistoryReview = { reference: SavedSectionReference; engineVersion: string; createdAt: string; status: HistoryReviewStatus; findingsCount: number | null };
export type HistoryWholeReview = { reference: WholeReviewReference; documentType: 'proposal' | 'report'; engineVersion: string; createdAt: string; status: HistoryReviewStatus; counts: Readonly<WholeProjectReceipt['counts']> | null };
export type HistorySourceReview = { reference: SavedSectionReference; engineVersion: string; createdAt: string; status: HistoryReviewStatus; counts: Readonly<SavedSourceUseReceipt['counts']> | null };
export type HistoryVersion = { inputId: string; capturedAt: string; savedAt: string; status: 'current' | 'earlier-draft' | 'guide-changed'; reviews: HistoryReview[]; wholeReviews: HistoryWholeReview[]; sourceReviews: HistorySourceReview[] };

export async function loadProjectReviewHistory(input: RevisionScope, archive: Archive, reviews: Reviews, readSaved: SavedProjectReader, pack: CurriculumPack = regionalDiplomaPack, wholeReviews?: WholeReviews, sourceReviews?: SourceReviews) {
  const scope = z.object({ ownerId: z.string().min(1).max(200), projectId: z.string().min(1).max(200) }).strict().parse(input);
  if (!scope.ownerId.trim() || !scope.projectId.trim()) throw new Error('Open history in the project owner account.');
  const policy = curriculumPackSchema.parse(pack);
  const readOwned = async (): Promise<Project> => {
    const project = await readSaved({ ...scope });
    if (!project || project.userId !== scope.ownerId || project.id !== scope.projectId) throw new Error('This project is no longer available in this account. History was not verified.');
    return structuredClone(project);
  };
  const current = await snapshotLegacyProject(await readOwned(), scope.ownerId, policy);
  const copies = await archive.list({ ...scope }), headers = await reviews.list({ ...scope }), wholeHeaders = wholeReviews ? await wholeReviews.list({ ...scope }) : [], sourceHeaders = sourceReviews ? await sourceReviews.list({ ...scope }) : [];
  if (new Set(copies.map(copy => copy.inputId)).size !== copies.length) throw new Error('History contains repeated saved-input identities. No current results were verified.');
  const seen = new Set<string>();
  const versions = copies.map<HistoryVersion>(copy => {
    if (copy.ownerId !== scope.ownerId || copy.projectId !== scope.projectId) throw new Error('An archived input belongs to another project. History was not verified.');
    const relationship = revisionRelationship(copy.snapshot, current);
    if (relationship === 'unrelated') throw new Error('An archived input belongs to another document. History was not verified.');
    return { inputId: copy.inputId, capturedAt: copy.capturedAt, savedAt: copy.snapshot.createdAt,
      status: relationship === 'same' ? 'current' : relationship === 'different-rules' ? 'guide-changed' : 'earlier-draft', reviews: [], wholeReviews: [], sourceReviews: [] };
  }).sort((a, b) => Date.parse(b.capturedAt) - Date.parse(a.capturedAt) || (a.inputId < b.inputId ? -1 : a.inputId > b.inputId ? 1 : 0));
  const unavailable: HistoryReview[] = [];
  for (const header of headers) {
    if (header.binding.ownerId !== scope.ownerId || header.binding.projectId !== scope.projectId || header.reference.projectId !== scope.projectId) throw new Error('A review belongs to another account or project. History was not verified.');
    const identity = JSON.stringify([header.reference.inputId, header.reference.sectionId, header.reference.componentId, header.engineVersion]);
    if (seen.has(identity)) throw new Error('History contains repeated review identities. No current results were verified.');
    seen.add(identity);
    const version = versions.find(version => version.inputId === header.reference.inputId);
    const copy = copies.find(copy => copy.inputId === header.reference.inputId);
    if (!version || !copy) { unavailable.push({ reference: header.reference, engineVersion: header.engineVersion, createdAt: header.createdAt, status: 'original-unavailable', findingsCount: null }); continue; }
    if (!sameRevision(header.binding, copy.snapshot.binding)) throw new Error('A review does not match its original saved input. No current results were verified.');
    const entry: HistoryReview = { reference: header.reference, engineVersion: header.engineVersion, createdAt: header.createdAt,
      status: version.status === 'guide-changed' ? 'guide-changed' : header.engineVersion !== SECTION_REVIEW_ENGINE ? 'checker-changed' : version.status, findingsCount: null };
    // Older guide/checker payloads stay metadata-only until their reader is available.
    if (entry.status !== 'guide-changed' && entry.status !== 'checker-changed') {
      const source = sectionFromArchivedInput(header.reference, copy, policy);
      const receipt = await reviews.get({ ...source, status: version.status === 'current' ? 'current' : 'saved-project-changed' });
      if (!receipt || receipt.createdAt !== header.createdAt) throw new Error('Review history changed while opening it. Reload history before using its current labels.');
      entry.findingsCount = receipt.findings.length;
    }
    version.reviews.push(Object.freeze(entry));
  }
  const unavailableWhole: HistoryWholeReview[] = [];
  for (const header of wholeHeaders) {
    if (header.binding.ownerId !== scope.ownerId || header.binding.projectId !== scope.projectId) throw new Error('A whole-project check belongs to another account or project. History was not verified.');
    const identity = JSON.stringify(['whole-project', header.inputId, header.engineVersion]);
    if (seen.has(identity)) throw new Error('History contains repeated whole-project check identities. No current results were verified.');
    seen.add(identity);
    const reference = Object.freeze({ projectId: scope.projectId, inputId: header.inputId });
    const version = versions.find(version => version.inputId === header.inputId), copy = copies.find(copy => copy.inputId === header.inputId);
    const entry: HistoryWholeReview = { reference, documentType: header.documentType, engineVersion: header.engineVersion, createdAt: header.checkedAt, status: 'original-unavailable', counts: null };
    if (!version || !copy) { unavailableWhole.push(Object.freeze(entry)); continue; }
    if (!sameRevision(header.binding, copy.snapshot.binding) || header.documentType !== copy.snapshot.original.type) throw new Error('A whole-project check does not match its original saved input. No current results were verified.');
    entry.status = version.status === 'guide-changed' ? 'guide-changed' : header.engineVersion !== WHOLE_PROJECT_REVIEW_ENGINE ? 'checker-changed' : version.status;
    if (entry.status !== 'guide-changed' && entry.status !== 'checker-changed') {
      const raw = await wholeReviews!.get({ ...scope }, header.inputId);
      if (!raw) throw new Error('Whole-project review history changed while opening it. Reload history before using its current labels.');
      const receipt = await verifyWholeProjectReceipt(raw, copy);
      if (receipt.checkedAt !== header.checkedAt) throw new Error('Whole-project review history changed while opening it. Reload history before using its current labels.');
      entry.counts = Object.freeze({ ...receipt.counts });
    }
    version.wholeReviews.push(Object.freeze(entry));
  }
  const unavailableSource: HistorySourceReview[] = [];
  for (const header of sourceHeaders) {
    if (header.binding.ownerId !== scope.ownerId || header.binding.projectId !== scope.projectId || header.reference.projectId !== scope.projectId) throw new Error('A source-use check belongs to another account or project. History was not verified.');
    const identity = JSON.stringify(['source-use', header.reference.inputId, header.reference.sectionId, header.reference.componentId, header.engineVersion]);
    if (seen.has(identity)) throw new Error('History contains repeated source-use check identities. No current results were verified.');
    seen.add(identity);
    const version = versions.find(v => v.inputId === header.reference.inputId), copy = copies.find(c => c.inputId === header.reference.inputId);
    const entry: HistorySourceReview = { reference: Object.freeze({ ...header.reference }), engineVersion: header.engineVersion, createdAt: header.checkedAt, status: 'original-unavailable', counts: null };
    if (!version || !copy) { unavailableSource.push(Object.freeze(entry)); continue; }
    if (!sameRevision(header.binding, copy.snapshot.binding)) throw new Error('A source-use check does not match its original saved input. No current results were verified.');
    entry.status = version.status === 'guide-changed' ? 'guide-changed' : header.engineVersion !== SAVED_SOURCE_USE_ENGINE ? 'checker-changed' : version.status;
    if (entry.status !== 'guide-changed' && entry.status !== 'checker-changed') {
      const raw = await sourceReviews!.get({ ...scope }, header.reference);
      if (!raw) throw new Error('Source-use review history changed while opening. Reload history before using its current labels.');
      const receipt = verifySavedSourceUseReceipt(raw, copy);
      if (receipt.checkedAt !== header.checkedAt || JSON.stringify(receipt.reference) !== JSON.stringify(header.reference)) throw new Error('Source-use review history changed while opening. Reload history before using its current labels.');
      entry.counts = Object.freeze({ ...receipt.counts });
    }
    version.sourceReviews.push(Object.freeze(entry));
  }
  const final = await snapshotLegacyProject(await readOwned(), scope.ownerId, policy);
  if (!sameRevision(current.binding, final.binding)) throw new Error('The saved project changed while history was loading. Reload history; your writing is unchanged.');
  const entries = [...versions.flatMap(version => [...version.reviews, ...version.wholeReviews, ...version.sourceReviews]), ...unavailable, ...unavailableWhole, ...unavailableSource];
  return Object.freeze({ versions: Object.freeze(versions.map(version => Object.freeze({ ...version, reviews: Object.freeze(version.reviews), wholeReviews: Object.freeze(version.wholeReviews.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.engineVersion.localeCompare(b.engineVersion))), sourceReviews: Object.freeze(version.sourceReviews) }))),
    unavailable: Object.freeze(unavailable.map(entry => Object.freeze(entry))), unavailableWhole: Object.freeze(unavailableWhole), unavailableSource: Object.freeze(unavailableSource), checkedAt: new Date().toISOString(),
    currentInputPinned: versions.some(version => version.status === 'current'), currentUpdatedAt: final.createdAt,
    counts: Object.freeze({ current: entries.filter(entry => entry.status === 'current').length,
      earlierOrChanged: entries.filter(entry => entry.status !== 'current' && entry.status !== 'original-unavailable').length,
      unavailable: unavailable.length + unavailableWhole.length + unavailableSource.length }) });
}
export type ProjectReviewHistory = Awaited<ReturnType<typeof loadProjectReviewHistory>>;
