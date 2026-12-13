import { projectSectionSourceSchema, type ProjectSectionSource } from './projectCorrection';
import { writingSourceContextSchema, type WritingSourceContext } from './writingSourceContext';

export type ReviewToolHandoff = {
  sourceTool: "document-analysis" | "content-improvement" | "plagiarism-checker" | "humanizer" | "project-editor";
  ownerId?: string;
  projectSection?: ProjectSectionSource;
  fileName?: string;
  documentType?: string;
  section?: string;
  selectedText: string;
  issueLabel?: string;
  pageNumber?: number | null;
  createdAt?: string;
  sourceMatch?: WritingSourceContext;
};

const HANDOFF_STORAGE_KEY = "uhpab-review-tool-handoff";

export const toolHandoffLabels: Record<ReviewToolHandoff["sourceTool"], string> = {
  "document-analysis": "Document analysis",
  "content-improvement": "Writing improvement",
  "plagiarism-checker": "Source-use review",
  humanizer: "Wording review",
  'project-editor': 'Saved manuscript',
};

export const toolHandoffRoutes: Record<ReviewToolHandoff["sourceTool"], string> = {
  "document-analysis": "/document-analysis",
  "content-improvement": "/content-improvement",
  "plagiarism-checker": "/plagiarism-checker",
  humanizer: "/humanizer",
  'project-editor': '/projects',
};

export const isReviewToolHandoff = (value: unknown): value is ReviewToolHandoff => {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<ReviewToolHandoff>;
  return (
    candidate.sourceTool === "document-analysis" ||
    candidate.sourceTool === "content-improvement" ||
    candidate.sourceTool === "plagiarism-checker" ||
    candidate.sourceTool === "humanizer" || candidate.sourceTool === 'project-editor'
  ) && typeof candidate.selectedText === "string" && candidate.selectedText.length <= 1000000
    && (candidate.ownerId === undefined || typeof candidate.ownerId === 'string')
    && (!candidate.projectSection || projectSectionSourceSchema.safeParse(candidate.projectSection).success)
    && (candidate.sourceMatch === undefined || candidate.sourceTool === 'plagiarism-checker' && writingSourceContextSchema.safeParse(candidate.sourceMatch).success);
};

export const getToolHandoffLabel = (sourceTool: ReviewToolHandoff["sourceTool"]) =>
  toolHandoffLabels[sourceTool];

export const getToolHandoffRoute = (sourceTool: ReviewToolHandoff["sourceTool"]) =>
  toolHandoffRoutes[sourceTool];

export const saveToolHandoff = (handoff: ReviewToolHandoff, ownerId = handoff.ownerId) => {
  if (!ownerId || !isReviewToolHandoff(handoff) || (handoff.ownerId && handoff.ownerId !== ownerId) || (handoff.projectSection && handoff.projectSection.ownerId !== ownerId)) return false;
  const payload: ReviewToolHandoff = {
    ...handoff,
    ownerId,
    createdAt: new Date().toISOString(),
  };

  try { window.localStorage.setItem(`${HANDOFF_STORAGE_KEY}:${ownerId}`, JSON.stringify(payload)); return true; } catch { return false; }
};

export const loadToolHandoff = (ownerId?: string): ReviewToolHandoff | null => {
  if (!ownerId) return null;
  try {
    const raw = window.localStorage.getItem(`${HANDOFF_STORAGE_KEY}:${ownerId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (isReviewToolHandoff(parsed) && parsed.ownerId === ownerId) return parsed;
    return null;
  } catch {
    return null;
  }
};

export const clearToolHandoff = (ownerId?: string) => {
  try { if (ownerId) window.localStorage.removeItem(`${HANDOFF_STORAGE_KEY}:${ownerId}`); } catch { /* Route state still works when storage is unavailable. */ }
};
