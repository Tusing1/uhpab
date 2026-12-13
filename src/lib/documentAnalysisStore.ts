import type { AnalysisResult, DocumentType } from "@/utils/documentAnalysis";
import type { ProjectReviewSource } from './projectCorrection';
import { assertDocumentDeletionAllowed, documentDeletionEnabled } from './researchRetention';
import { usesPrivateCloud, listPrivateResearchRecords, getPrivateResearchRecord, savePrivateResearchRecord, keepPrivateResearchDocument, deletePrivateResearchDocument, defaultDocumentExpiry, isResearchDocumentExpired } from './privateResearchStorage';

const DB_NAME = "uhpab-document-analysis";
const DB_VERSION = 1;
const STORE_NAME = "analysisDocuments";
export const ANALYSIS_ENGINE_VERSION = 9;

export type DocumentFingerprint = {
  contentHash: string;
  pageCount: number | null;
};

export type StoredAnalysisRecord = {
  id: string;
  userId: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  fileLastModified: number;
  contentHash: string;
  pageCount: number | null;
  documentType: DocumentType;
  component: string;
  result: AnalysisResult;
  file: Blob;
  createdAt: string;
  updatedAt: string;
  analysisRuns: number;
  cacheNotes: string[];
  engineVersion?: number;
  storagePath?: string;
  expiresAt?: string | null;
  keepDocument?: boolean;
  projectSource?: ProjectReviewSource;
};

type AnalysisLookup = {
  userId: string;
  documentType: DocumentType;
  component: string;
  fileName: string;
  fingerprint: DocumentFingerprint;
  assessmentMode?: 'structural' | 'strict';
  projectSource?: ProjectReviewSource;
};

type SaveAnalysisInput = AnalysisLookup & {
  file: File;
  result: AnalysisResult;
  reusedFromId?: string;
  cacheNotes?: string[];
  keepDocument?: boolean;
};

const hasIndexedDb = () => typeof indexedDB !== "undefined";

const openAnalysisDb = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    if (!hasIndexedDb()) {
      reject(new Error("IndexedDB is not available in this browser."));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
      store.createIndex("byExactAnalysis", ["userId", "contentHash", "documentType", "component"], {
        unique: false,
      });
      store.createIndex("byDocumentName", ["userId", "fileName", "documentType", "component"], {
        unique: false,
      });
      store.createIndex("byUserUpdated", ["userId", "updatedAt"], { unique: false });
    };

    request.onerror = () => reject(request.error);
    request.onsuccess = async () => {
      const db = request.result;
      try {
        const records = await requestToPromise<StoredAnalysisRecord[]>(transactionStore(db, 'readonly').getAll());
        const expired = records.filter(record => isResearchDocumentExpired(record));
        if (documentDeletionEnabled && expired.length) {
          const store = transactionStore(db, 'readwrite');
          const pending = expired.map(record => requestToPromise(store.delete(record.id)));
          await Promise.all(pending);
        }
        resolve(db);
      } catch (error) { db.close(); reject(error); }
    };
  });

const transactionStore = (db: IDBDatabase, mode: IDBTransactionMode) =>
  db.transaction(STORE_NAME, mode).objectStore(STORE_NAME);

const requestToPromise = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });

const getAllFromIndex = <T>(index: IDBIndex, query?: IDBValidKey | IDBKeyRange) =>
  new Promise<T[]>((resolve, reject) => {
    const request = index.getAll(query);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result as T[]);
  });

const countPdfPages = (text: string) => {
  const matches = text.match(/\/Type\s*\/Page\b/g);
  return matches?.length ?? null;
};

const getPageCountHint = (file: File, buffer: ArrayBuffer) => {
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
    return null;
  }

  const text = new TextDecoder("latin1").decode(buffer);
  return countPdfPages(text);
};

const bufferToHex = (buffer: ArrayBuffer) =>
  Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");

export const createDocumentFingerprint = async (file: File): Promise<DocumentFingerprint> => {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);

  return {
    contentHash: bufferToHex(digest),
    pageCount: getPageCountHint(file, buffer),
  };
};

export const findReusableAnalysis = async ({
  userId,
  documentType,
  component,
  fileName,
  fingerprint,
  assessmentMode = 'strict',
  projectSource,
}: AnalysisLookup): Promise<{ record: StoredAnalysisRecord | null; notes: string[] }> => {
  const notes: string[] = [];
  if (assessmentMode === 'strict' && usesPrivateCloud(userId)) {
    const records = await listPrivateResearchRecords(userId, 100);
    const record = records.find(item => item.contentHash === fingerprint.contentHash && item.documentType === documentType && item.component === component && item.engineVersion === ANALYSIS_ENGINE_VERSION && item.result.rubricScore?.assessmentMode === 'strict');
    return { record: record || null, notes: record ? ['Same file fingerprint found. Returning the saved private examiner review without extending its deadline.'] : [] };
  }
  const db = await openAnalysisDb();

  try {
    const store = transactionStore(db, "readonly");
    const exactIndex = store.index("byExactAnalysis");
    const exactMatches = await getAllFromIndex<StoredAnalysisRecord>(
      exactIndex,
      IDBKeyRange.only([userId, fingerprint.contentHash, documentType, component])
    );
    const exactMatch = exactMatches.filter(item => item.engineVersion === ANALYSIS_ENGINE_VERSION && item.result.rubricScore?.assessmentMode === assessmentMode && JSON.stringify(item.projectSource || null) === JSON.stringify(projectSource || null)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];

    if (exactMatch) {
      notes.push("Same file fingerprint found. Returning the saved analysis result.");
      return { record: exactMatch, notes };
    }

    if (exactMatch) {
      notes.push("A previous result exists, but the marking engine has changed. A fresh check is needed.");
    }

    const nameIndex = store.index("byDocumentName");
    const namedMatches = await getAllFromIndex<StoredAnalysisRecord>(
      nameIndex,
      IDBKeyRange.only([userId, fileName, documentType, component])
    );
    const previousVersion = namedMatches.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];

    if (previousVersion) {
      if (
        fingerprint.pageCount !== null &&
        previousVersion.pageCount !== null &&
        fingerprint.pageCount > previousVersion.pageCount
      ) {
        notes.push(
          `Page count increased from ${previousVersion.pageCount} to ${fingerprint.pageCount}. A fresh check is needed.`
        );
      } else {
        notes.push("File name matched an earlier upload, but the content fingerprint changed. A fresh check is needed.");
      }
    }

    return { record: null, notes };
  } finally {
    db.close();
  }
};

export const saveAnalysisRecord = async ({
  userId,
  documentType,
  component,
  file,
  fingerprint,
  result,
  reusedFromId,
  cacheNotes = [],
  keepDocument = false,
  projectSource,
}: SaveAnalysisInput): Promise<StoredAnalysisRecord> => {
  if (reusedFromId) {
    const existing = await getAnalysisRecord(reusedFromId, userId);
    if (!existing || existing.userId !== userId || existing.contentHash !== fingerprint.contentHash || existing.documentType !== documentType || existing.component !== component || existing.engineVersion !== ANALYSIS_ENGINE_VERSION || JSON.stringify(existing.projectSource || null) !== JSON.stringify(projectSource || null)) throw new Error('The saved review does not match this account, document or saved version.');
    return existing;
  }
  if (result.rubricScore?.assessmentMode === 'strict' && usesPrivateCloud(userId)) return savePrivateResearchRecord({ userId, documentType, component, file, fingerprint, result, cacheNotes, keepDocument, engineVersion: ANALYSIS_ENGINE_VERSION });
  const db = await openAnalysisDb();
  const now = new Date().toISOString();

  try {
    const store = transactionStore(db, "readwrite");
    const record: StoredAnalysisRecord = {
          id: crypto.randomUUID(),
          userId,
          fileName: file.name,
          fileType: file.type || "unknown",
          fileSize: file.size,
          fileLastModified: file.lastModified,
          contentHash: fingerprint.contentHash,
          pageCount: fingerprint.pageCount,
          documentType,
          component,
          result,
          file,
          createdAt: now,
          projectSource,
          expiresAt: keepDocument ? null : defaultDocumentExpiry(),
          keepDocument,
          updatedAt: now,
          analysisRuns: 1,
          cacheNotes,
          engineVersion: ANALYSIS_ENGINE_VERSION,
        };

    const committed = new Promise<void>((resolve, reject) => {
      store.transaction.oncomplete = () => resolve();
      store.transaction.onabort = () => reject(store.transaction.error || new Error('The document review save was not confirmed.'));
      store.transaction.onerror = () => reject(store.transaction.error || new Error('The document review save failed.'));
    });
    store.put(record);
    await committed;
    return record;
  } finally {
    db.close();
  }
};

export const listAnalysisRecords = async (userId: string, limit = 6): Promise<StoredAnalysisRecord[]> => {
  const cloudRecords = usesPrivateCloud(userId) ? await listPrivateResearchRecords(userId, limit) : [];
  const db = await openAnalysisDb();

  try {
    const store = transactionStore(db, "readonly");
    const records = await getAllFromIndex<StoredAnalysisRecord>(
      store.index("byUserUpdated"),
      IDBKeyRange.bound([userId, ""], [userId, "\uffff"])
    );

    return [...cloudRecords, ...records].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, limit);
  } finally {
    db.close();
  }
};

export const getAnalysisRecord = async (recordId: string, userId?: string): Promise<StoredAnalysisRecord | null> => {
  const db = await openAnalysisDb();

  try {
    const record = await requestToPromise<StoredAnalysisRecord | undefined>(
      transactionStore(db, "readonly").get(recordId)
    );

    if (record) return !userId || record.userId === userId ? record : null;
    if (userId && usesPrivateCloud(userId)) {
      const cloud = await getPrivateResearchRecord(recordId);
      return cloud?.userId === userId ? cloud : null;
    }
    return null;
  } finally {
    db.close();
  }
};

export const deleteAnalysisRecord = async (recordId: string, userId: string): Promise<boolean> => {
  assertDocumentDeletionAllowed();
  if (usesPrivateCloud(userId)) return deletePrivateResearchDocument(recordId, userId);
  const db = await openAnalysisDb();

  try {
    const store = transactionStore(db, "readwrite");
    const record = await requestToPromise<StoredAnalysisRecord | undefined>(store.get(recordId));

    if (!record || record.userId !== userId) return false;

    await requestToPromise(store.delete(recordId));
    return true;
  } finally {
    db.close();
  }
};

export const setAnalysisDocumentRetention = async (recordId: string, userId: string, keep: boolean) => {
  if (usesPrivateCloud(userId)) return keepPrivateResearchDocument(recordId, keep);
  const db = await openAnalysisDb();
  try {
    const record = await requestToPromise<StoredAnalysisRecord | undefined>(transactionStore(db, 'readonly').get(recordId));
    if (!record || record.userId !== userId) throw new Error('The document is expired or unavailable.');
    const updated = { ...record, keepDocument: keep, expiresAt: keep ? null : defaultDocumentExpiry() };
    await requestToPromise(transactionStore(db, 'readwrite').put(updated));
    return updated;
  } finally { db.close(); }
};
