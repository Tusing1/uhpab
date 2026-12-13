import { cloudArchiveHash as hash, cloudArchiveWireText as wire } from './researchWorkspace/wireIntegrity';
import type { EditorialDecision } from './academicWritingReview';

export const EDITORIAL_EXPORT_VERSION = 'editorial-prepared-pdf-1';
export const EDITORIAL_TEXT_EXPORT_VERSION = 'editorial-accepted-text-pdf-1';
export type EditorialPdfFormat = 'review' | 'accepted-text';
export type EditorialPdfManifest = { version: typeof EDITORIAL_EXPORT_VERSION | typeof EDITORIAL_TEXT_EXPORT_VERSION; reviewId: string; decisionsHash: string; count: number; fileNameHash: string; pages: number; reportId: string };
export async function editorialExportIdentity(reviewId: string, decisions: EditorialDecision[], fileName: string, format: EditorialPdfFormat = 'review') {
  return { version: format === 'accepted-text' ? EDITORIAL_TEXT_EXPORT_VERSION : EDITORIAL_EXPORT_VERSION, reviewId, decisionsHash: await hash(wire(decisions)), count: decisions.length, fileNameHash: await hash(fileName) } as const;
}
export const editorialPdfSubject = (manifest: Omit<EditorialPdfManifest, 'pages' | 'reportId'>) =>
  [manifest.version, manifest.reviewId, manifest.decisionsHash, manifest.count, manifest.fileNameHash].join('|');
