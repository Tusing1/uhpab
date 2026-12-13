import { savedSectionReferenceSchema, resolveSavedSection } from './sectionHandoff';
import { prepareSectionCorrection, applySectionCorrection, type PreparedSectionCorrection } from './sectionCorrection';
import type { OverviewHost } from './projectOverviewHistory';

export async function openOverviewCorrection(input: unknown, host: OverviewHost) {
  const reference = savedSectionReferenceSchema.parse(input);
  if (reference.projectId !== host.projectId || reference.purpose !== 'improve') throw new Error('Open a correction from this project\'s saved section review.');
  const source = await resolveSavedSection(reference, host.ownerId, host.archive, host.readSaved);
  if (source.status !== 'current') throw new Error('This review belongs to an earlier saved draft. Save and review the current version before correcting it here.');
  const review = await host.reviews.get(source);
  if (!review) throw new Error('A verified wording review is required for this section. Open its saved version and review it first.');
  const latest = await resolveSavedSection(reference, host.ownerId, host.archive, host.readSaved);
  if (latest.status !== 'current') throw new Error('The saved draft changed while opening this correction. The original has not been replaced.');
  return { source: latest, review };
}

export async function previewOverviewCorrection(reference: unknown, replacement: string, host: OverviewHost) {
  const { source } = await openOverviewCorrection(reference, host);
  return prepareSectionCorrection(source.reference, replacement, host);
}

export async function saveOverviewCorrection(proposal: PreparedSectionCorrection, confirmedHash: string, host: OverviewHost, writeProject: Parameters<typeof applySectionCorrection>[3]) {
  await openOverviewCorrection(proposal.reference, host);
  return applySectionCorrection(proposal, confirmedHash, host, writeProject);
}
