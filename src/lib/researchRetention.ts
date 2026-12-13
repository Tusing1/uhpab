export const documentDeletionEnabled = false;
export const documentDeletionNotice = 'Document and review deletion is disabled until a retention policy is agreed.';
export const assertDocumentDeletionAllowed = () => {
  if (!documentDeletionEnabled) throw new Error(documentDeletionNotice);
};

export const defaultDocumentExpiry = (now = Date.now()) => new Date(now + 7 * 86400000).toISOString();
export const isResearchDocumentExpired = (record: { keepDocument?: boolean; expiresAt?: string | null; createdAt: string }, now = Date.now()) =>
  documentDeletionEnabled && !record.keepDocument && new Date(record.expiresAt || defaultDocumentExpiry(new Date(record.createdAt).getTime())).getTime() <= now;
