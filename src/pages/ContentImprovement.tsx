import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { WorkspacePage, WorkspacePageHeader } from "@/components/workspace/WorkspacePage";
import {
  DocumentUploadField,
  SavedWorkCard,
  WorkspaceActionDock,
  WorkspaceCountBadge,
  WorkspaceEmptyState,
  WorkspaceSectionHeader,
  WorkspaceStatusNote,
  WorkspaceTextField,
} from "@/components/workspace/WorkspaceWorkflow";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { OperationProgress } from "@/components/ui/operation-progress";
import { toast } from "sonner";
import {
  createImprovementDownload,
  type ImprovementCategory,
  type ImprovementResult,
} from "@/lib/contentImprovementEngine";
import { improveResearchContent } from '@/lib/contentImprovementV2';
import { useProjects } from '@/contexts/ProjectContext';
import { captureProjectSection, sectionEditorUrl } from '@/lib/projectCorrection';
import { ProjectCorrectionReview } from '@/components/projects/ProjectCorrectionReview';
import {
  downloadCleanContentImprovementPdf,
  downloadContentImprovementPdf,
} from "@/lib/contentImprovementReport";
import { useAuth } from "@/contexts/AuthContext";
import { extractDocumentText, type ExtractedDocumentText } from "@/lib/documentTextExtraction";
import {
  clearToolHandoff,
  getToolHandoffLabel,
  getToolHandoffRoute,
  isReviewToolHandoff,
  loadToolHandoff,
  saveToolHandoff,
  type ReviewToolHandoff,
} from "@/lib/toolHandoff";
import {
  createToolTextFingerprint,
  findReusableToolResult,
  getToolResultRecord,
  listToolResultRecords,
  saveToolResult,
  type StoredToolResultRecord,
} from "@/lib/toolResultStore";
import { sanitizeFileName, triggerBrowserDownload } from "@/lib/download";
import { runtimeConfig, isSupabaseConfigured } from "@/lib/runtimeConfig";
import { isSavedWritingToolLink } from "@/lib/projectWorkspaceNavigation";
import {
  ArrowRight,
  Clipboard,
  Download,
  FileCheck2,
  FileText,
  Highlighter,
  Loader2,
  PenLine,
  Sparkles,
  RotateCcw,
  Wand2,
} from "lucide-react";

const categoryStyles: Record<ImprovementCategory, string> = {
  Grammar: "border-rose-200 bg-rose-50 text-rose-900",
  "Academic tone": "border-violet-200 bg-violet-50 text-violet-900",
  Structure: "border-sky-200 bg-sky-50 text-sky-900",
  "Citation support": "border-amber-200 bg-amber-50 text-amber-900",
  Clarity: "border-emerald-200 bg-emerald-50 text-emerald-900",
};

const improvementSteps = [
  "Prepare text",
  "Review issues",
  "Improve wording",
  "Save result",
];

const downloadTextFile = (text: string, fileName: string) => {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  triggerBrowserDownload(url, fileName);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
};

const getRouteToolResultRecordId = (state: unknown) => {
  if (!state || typeof state !== "object") return null;
  const candidate = state as { toolResultRecordId?: unknown };
  return typeof candidate.toolResultRecordId === "string" ? candidate.toolResultRecordId : null;
};

const ContentImprovementLegacy = () => {
  const { user } = useAuth();
  const projectAccess = useProjects();
  const readProject = React.useRef(projectAccess.readSavedProject); readProject.current = projectAccess.readSavedProject;
  const navigate = useNavigate();
  const location = useLocation();
  const [originalText, setOriginalText] = useState("");
  const [improvedText, setImprovedText] = useState("");
  const [fileName, setFileName] = useState("");
  const [isExtracting, setIsExtracting] = useState(false);
  const [isImproving, setIsImproving] = useState(false);
  const [extractedDocument, setExtractedDocument] = useState<ExtractedDocumentText | null>(null);
  const [result, setResult] = useState<ImprovementResult | null>(null);
  const [handoff, setHandoff] = useState<ReviewToolHandoff | null>(null);
  const [recentResults, setRecentResults] = useState<StoredToolResultRecord<"content-improvement">[]>([]);
  const [resultReused, setResultReused] = useState(false);
  const [improvementProgress, setImprovementProgress] = useState(0);
  const [improvementStage, setImprovementStage] = useState("Preparing text");
  const [uploadError, setUploadError] = useState("");
  const [saveWarning, setSaveWarning] = useState(false);
  const [sourceError, setSourceError] = useState('');
  const [sourceLoading, setSourceLoading] = useState(false);
  const busy = isExtracting || isImproving || sourceLoading;

  const userId = user?.id || "guest";
  const wordCount = useMemo(() => originalText.trim().split(/\s+/).filter(Boolean).length, [originalText]);
  const improvedWordCount = useMemo(() => improvedText.trim().split(/\s+/).filter(Boolean).length, [improvedText]);
  const issueCounts = useMemo(() => {
    const counts = new Map<ImprovementCategory, number>();
    result?.issues.forEach((issue) => counts.set(issue.category, (counts.get(issue.category) ?? 0) + 1));
    return counts;
  }, [result]);
  const handoffSourceLabel = handoff ? getToolHandoffLabel(handoff.sourceTool) : null;
  const routeToolResultRecordId = useMemo(
    () => getRouteToolResultRecordId(location.state),
    [location.state]
  );

  useEffect(() => {
    let cancelled = false;
    setRecentResults([]);
    listToolResultRecords(userId, "content-improvement")
      .then(records => { if (!cancelled) setRecentResults(records); })
      .catch((error) => console.error("Failed to load improvement history:", error));
    return () => { cancelled = true; };
  }, [userId]);

  useEffect(() => {
    setOriginalText(''); setImprovedText(''); setResult(null); setHandoff(null); setFileName(''); setExtractedDocument(null); setSourceError('');
  }, [userId]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const projectId = params.get('project');
    if (!projectId || routeToolResultRecordId) return;
    let cancelled = false;
    setSourceLoading(true); setSourceError(''); setHandoff(null); setResult(null); setOriginalText(''); setImprovedText('');
    void (async () => {
      try {
        const project = await readProject.current(projectId);
        if (!project) throw new Error('This saved project is unavailable in your account.');
        const captured = await captureProjectSection(project, userId, params.get('section') || '', params.get('component') || '');
        if (cancelled) return;
        const incoming: ReviewToolHandoff = { sourceTool: 'project-editor', ownerId: userId, projectSection: captured.source, selectedText: captured.text, fileName: project.title, documentType: project.type, section: `${captured.source.section} / ${captured.source.component}` };
        setHandoff(incoming); setOriginalText(incoming.selectedText); setFileName(project.title); saveToolHandoff(incoming, userId);
      } catch (cause) { if (!cancelled) setSourceError(cause instanceof Error ? cause.message : 'The section could not be opened.'); }
      finally { if (!cancelled) setSourceLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [location.search, routeToolResultRecordId, userId]);

  useEffect(() => {
    if (routeToolResultRecordId || new URLSearchParams(location.search).has('project')) return;
    const routeState = isReviewToolHandoff(location.state) && location.state.ownerId === userId ? location.state : null;
    const incoming = routeState ?? loadToolHandoff(userId);
    if (!incoming?.selectedText) return;

    if (routeState) saveToolHandoff(routeState, userId);
    setHandoff(incoming);
    setOriginalText(incoming.selectedText);
    setFileName(incoming.fileName || "handoff-section.txt");
    setResultReused(false);
  }, [location.state, location.search, routeToolResultRecordId, userId]);

  const resetWorkspace = () => {
    clearToolHandoff(userId);
    if (location.search) navigate('/content-improvement', { replace: true, state: null });
    setSourceError('');
    setOriginalText("");
    setImprovedText("");
    setFileName("");
    setExtractedDocument(null);
    setResult(null);
    setHandoff(null);
    setResultReused(false);
    setUploadError("");
    setSaveWarning(false);
  };

  const returnToSourceTool = () => {
    if (!handoff) return;
    if (handoff.projectSection) { navigate(sectionEditorUrl(handoff.projectSection)); return; }
    navigate(getToolHandoffRoute(handoff.sourceTool), { state: handoff });
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file || busy) return;

    setIsExtracting(true);
    setUploadError("");

    try {
      const extracted = await extractDocumentText(file);
      setExtractedDocument(extracted);
      setOriginalText(extracted.text);
      setFileName(file.name);
      setResult(null);
      setImprovedText("");
      setHandoff(null);
      setResultReused(false);
      setSaveWarning(false);
      toast.success(`Extracted ${extracted.wordCount.toLocaleString()} words from ${file.name}`);
    } catch (error) {
      console.error("Content extraction failed:", error);
      const message = error instanceof Error ? error.message : "Failed to extract content";
      setUploadError(message);
      toast.error("Document not opened", { description: "Your current text and review have been kept." });
    } finally {
      input.value = "";
      setIsExtracting(false);
    }
  };

  const handleImprove = async () => {
    if (busy) return;
    if (!originalText.trim()) {
      toast.error("Add a paragraph or upload a document first");
      return;
    }

    setIsImproving(true);
    setSaveWarning(false);
    setResultReused(false);
    setImprovementProgress(10);
    setImprovementStage("Preparing the section without changing its meaning");

    try {
      setImprovementProgress(22);
      setImprovementStage("Creating a secure fingerprint for saved-work checks");
      const fingerprint = await createToolTextFingerprint(originalText);
      setImprovementProgress(38);
      setImprovementStage("Checking for a saved improvement of this exact text");
      const reusable = await findReusableToolResult<"content-improvement">({
        userId,
        tool: "content-improvement",
        fingerprint,
      });

      if (reusable.record && reusable.record.result.originalText === originalText) {
        setImprovementProgress(78);
        setImprovementStage("Restoring the verified writing improvement");
        await new Promise((resolve) => setTimeout(resolve, 350));
        const reusedResult: ImprovementResult = {
          ...reusable.record.result,
          sourceContext: handoff,
        };
        setResult(reusedResult);
        setImprovedText(reusedResult.improvedText);
        setResultReused(true);
        setRecentResults(await listToolResultRecords(userId, "content-improvement"));
        setImprovementProgress(100);
        setImprovementStage("Improved text ready");
        toast.success("Saved wording review opened");
        return;
      }

      setImprovementProgress(54);
      setImprovementStage("Reviewing grammar, academic tone, structure, citations, and clarity");
      await new Promise((resolve) => setTimeout(resolve, 300));
      setImprovementProgress(72);
      setImprovementStage("Applying focused corrections while preserving facts and meaning");
      const nextResult = improveResearchContent(originalText, handoff);
      setImprovementProgress(88);
      setImprovementStage("Saving the improved text and change list");
      await saveToolResult({
        userId,
        tool: "content-improvement",
        fingerprint,
        inputText: originalText,
        result: nextResult,
        fileName: fileName || handoff?.fileName || "pasted-text.txt",
        sourceContext: handoff,
      });
      setResult(nextResult);
      setImprovedText(nextResult.improvedText);
      setRecentResults(await listToolResultRecords(userId, "content-improvement"));
      setImprovementProgress(100);
      setImprovementStage("Improved text ready");
      toast.success("Writing improvement complete", {
        description: `${nextResult.changes.length} ${nextResult.changes.length === 1 ? "change is" : "changes are"} ready to review.`,
      });
    } catch (error) {
      console.error("Failed to improve or store content:", error);
      const fallbackResult = improveResearchContent(originalText, handoff);
      setResult(fallbackResult);
      setImprovedText(fallbackResult.improvedText);
      setSaveWarning(true);
      setImprovementProgress(100);
      setImprovementStage("Improved text ready");
      toast.error("Local history was unavailable, so a fresh improvement was created");
    } finally {
      setIsImproving(false);
    }
  };

  const handleCopy = async () => {
    if (!improvedText.trim()) return;
    try {
      await navigator.clipboard.writeText(improvedText);
      toast.success("Improved text copied");
    } catch {
      toast.error("Copy unavailable", { description: "Select the improved text to copy it, or download a copy." });
    }
  };

  const handleDownload = () => {
    if (!improvedText.trim()) return;
    const baseName = fileName ? fileName.replace(/\.[^.]+$/, "") : "research-content";
    const payload = result
      ? createImprovementDownload({ ...result, improvedText })
      : improvedText;
    downloadTextFile(payload, sanitizeFileName(`improved-${baseName}.txt`));
  };

  const handleExportPdf = () => {
    if (!result) {
      toast.error("Run improvement before exporting a PDF review");
      return;
    }

    downloadContentImprovementPdf(
      { ...result, improvedText },
      fileName || result.sourceContext?.fileName || "content-improvement-review",
      user?.name || user?.email
    );
  };

  const handleExportCleanPdf = () => {
    if (!result) {
      toast.error("Run improvement before exporting a clean corrected PDF");
      return;
    }

    downloadCleanContentImprovementPdf(
      { ...result, improvedText },
      fileName || result.sourceContext?.fileName || "corrected-research-text"
    );
  };

  const loadSavedImprovement = React.useCallback((record: StoredToolResultRecord<"content-improvement">) => {
    const savedHandoff = record.sourceContext ?? null;
    setOriginalText(record.inputText || record.result.originalText || record.inputPreview);
    setImprovedText(record.result.improvedText);
    setFileName(record.fileName || "saved-improvement.txt");
    setResult(record.result);
    setHandoff(savedHandoff);
    setExtractedDocument(null);
    setResultReused(true);
    setSaveWarning(false);
    setUploadError("");
    toast.success("Saved improvement opened");
  }, []);

  useEffect(() => {
    if (!routeToolResultRecordId) return;

    let cancelled = false;
    getToolResultRecord<"content-improvement">(routeToolResultRecordId)
      .then((record) => {
        if (cancelled || !record || record.userId !== userId) return;
        loadSavedImprovement(record);
      })
      .catch((error) => console.error("Failed to restore saved improvement:", error));

    return () => {
      cancelled = true;
    };
  }, [routeToolResultRecordId, userId, loadSavedImprovement]);

  const downloadSavedImprovement = (record: StoredToolResultRecord<"content-improvement">) => {
    const baseName = (record.fileName || "saved-improvement").replace(/\.[^.]+$/, "");
    downloadTextFile(
      createImprovementDownload(record.result),
      sanitizeFileName(`improved-${baseName}.txt`)
    );
  };

  const exportSavedImprovementPdf = (record: StoredToolResultRecord<"content-improvement">) => {
    downloadContentImprovementPdf(
      record.result,
      record.fileName || "saved-improvement",
      user?.name || user?.email
    );
  };

  const exportSavedCleanImprovementPdf = (record: StoredToolResultRecord<"content-improvement">) => {
    downloadCleanContentImprovementPdf(
      record.result,
      record.fileName || "saved-improvement"
    );
  };

  const runPlagiarismCheck = () => {
    const textToCheck = improvedText.trim() || originalText.trim();
    if (!textToCheck) {
      toast.error("No text available to check");
      return;
    }

    const handoffPayload: ReviewToolHandoff = {
      ownerId: userId,
      projectSection: handoff?.projectSection,
      sourceTool: "content-improvement",
      fileName: fileName || "improved-content.txt",
      documentType: handoff?.documentType,
      section: handoff?.section,
      selectedText: textToCheck,
      issueLabel: handoff?.issueLabel
        ? `Improved content: ${handoff.issueLabel}`
        : "Improved content originality check",
      pageNumber: handoff?.pageNumber,
    };
    saveToolHandoff(handoffPayload, userId);
    navigate("/plagiarism-checker", { state: handoffPayload });
  };

  const runHumanReview = () => {
    const textToReview = improvedText.trim() || originalText.trim();
    if (!textToReview) {
      toast.error("No text available to review");
      return;
    }

    const handoffPayload: ReviewToolHandoff = {
      ownerId: userId,
      projectSection: handoff?.projectSection,
      sourceTool: "content-improvement",
      fileName: fileName || "improved-content.txt",
      documentType: handoff?.documentType,
      section: handoff?.section,
      selectedText: textToReview,
      issueLabel: handoff?.issueLabel
        ? `Improved content: ${handoff.issueLabel}`
        : "Improved content wording review",
      pageNumber: handoff?.pageNumber,
    };
    saveToolHandoff(handoffPayload, userId);
    navigate("/humanizer", { state: handoffPayload });
  };

  const checkSavedImprovement = (record: StoredToolResultRecord<"content-improvement">) => {
    const textToCheck = record.result.improvedText.trim();
    if (!textToCheck) {
      toast.error("No improved text available to check");
      return;
    }

    const handoffPayload: ReviewToolHandoff = {
      ownerId: userId,
      sourceTool: "content-improvement",
      fileName: record.fileName || "saved-improvement.txt",
      documentType: record.documentType,
      section: record.section,
      selectedText: textToCheck,
      issueLabel: record.issueLabel
        ? `Saved improvement: ${record.issueLabel}`
        : "Saved improvement originality check",
      pageNumber: record.pageNumber,
    };
    saveToolHandoff(handoffPayload, userId);
    navigate("/plagiarism-checker", { state: handoffPayload });
  };

  return (
    <DashboardLayout>
      <WorkspacePage width="wide" dockPadding={improvedText.trim() ? "expanded" : "none"}>
        <WorkspaceStatusNote title="Earlier writing-improvement method" tone="info" description="Earlier saved results keep their original method and scope. This is not the new accepted-edits review." />
        <p className="my-3 text-sm"><Link className="text-primary underline" to="/content-improvement">Open the accepted-edits writing workspace</Link></p>
        <WorkspacePageHeader
          eyebrow="Correction workspace"
          tone="success"
          icon={<PenLine size={14} />}
          title="Improve my writing"
          description="Review corrections to your wording and structure while keeping your facts, meaning and citations."
          actions={
            <>
              <Button onClick={handleImprove} disabled={busy || !originalText.trim()} className="gap-2">
                {isImproving ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                {isImproving ? "Improving text" : "Improve content"}
              </Button>
              <Button type="button" variant="outline" onClick={resetWorkspace} disabled={busy} className="gap-2 bg-card">
                <RotateCcw size={16} />
                Start fresh
              </Button>
              <Button asChild variant="outline" className="gap-2 bg-card">
                <Link to="/document-analysis">
                  Check my document
                  <ArrowRight size={16} />
                </Link>
              </Button>
            </>
          }
          aside={
            <>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-info-muted text-info shadow-sm">
                  <PenLine size={21} />
                </div>
                <div className="min-w-0">
                  <h2 className="font-semibold">Current source</h2>
                  <p className="truncate text-sm text-muted-foreground">
                    {handoff ? `${handoff.issueLabel || "Selected section"}${handoff.pageNumber ? `, page ${handoff.pageNumber}` : ""}` : "Paste text or upload a file to begin."}
                  </p>
                </div>
              </div>
              {handoff && (
                <div className="mt-4 space-y-4">
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="outline" className="bg-info-muted text-info-foreground">{handoffSourceLabel}</Badge>
                    {handoff.fileName && <Badge variant="outline" className="max-w-full truncate bg-muted/50">{handoff.fileName}</Badge>}
                    {handoff.documentType && <Badge variant="outline" className="bg-muted/50">{handoff.documentType}</Badge>}
                    {handoff.section && <Badge variant="outline" className="max-w-full truncate bg-muted/50">{handoff.section}</Badge>}
                  </div>
                  {handoff.sourceTool !== "content-improvement" && (
                    <Button type="button" variant="outline" size="sm" className="gap-2 bg-card" onClick={returnToSourceTool}>
                      Return to {handoffSourceLabel}
                      <ArrowRight size={14} />
                    </Button>
                  )}
                </div>
              )}
              {result && (
                <div className="mt-5 grid gap-2 sm:grid-cols-2">
                  {Array.from(issueCounts.entries()).map(([category, count]) => (
                    <div key={category} className={`rounded-lg border px-3 py-2 text-sm ${categoryStyles[category]}`}>
                      <span className="font-semibold">{count}</span> {category}
                    </div>
                  ))}
                </div>
              )}
            </>
          }
        >
            {isImproving && (
              <OperationProgress
                title="Improving this research section"
                stage={improvementStage}
                value={improvementProgress}
                steps={improvementSteps}
                className="mt-5"
              />
            )}
        </WorkspacePageHeader>

        {sourceLoading && <WorkspaceStatusNote className="mt-5" title="Opening saved section" description="Checking the saved manuscript version. Nothing will be replaced automatically." />}
        {sourceError && <WorkspaceStatusNote className="mt-5" tone="warning" title="Section not opened" description={sourceError} actions={<Button asChild variant="outline"><Link to="/projects">My research work</Link></Button>} />}
        {handoff?.projectSection && <ProjectCorrectionReview source={handoff.projectSection} originalText={originalText} improvedText={improvedText} disabled={busy || !result} />}

        {result && !busy && (
          <WorkspaceStatusNote
            className="mt-5"
            tone={saveWarning || improvedText !== result.improvedText ? "warning" : "success"}
            title={saveWarning ? "Saved copy not confirmed" : improvedText !== result.improvedText ? "Unsaved edits" : resultReused ? "Saved review opened" : "Saved in this browser"}
            description={saveWarning ? "Your result is available here. Download a copy before leaving this page." : improvedText !== result.improvedText ? "Your edits are included in downloads, but are not saved in the review archive or checked again." : "This review is available in My research work on this device."}
          />
        )}

        <section className="mt-8 grid min-w-0 gap-5 xl:grid-cols-2">
          <Card className="study-card min-w-0 rounded-lg p-6">
            <WorkspaceSectionHeader
              title="Original text"
              description={`${wordCount.toLocaleString()} words ready for correction.`}
              icon={<FileText size={18} />}
            />

            <div className="space-y-4">
              <DocumentUploadField
                id="content-file"
                label="Research document"
                prompt="Upload PDF, DOCX, or TXT"
                description="The extracted text will be placed in the editor below."
                accept=".pdf,.docx,.txt"
                fileName={fileName}
                errorId={uploadError ? 'content-file-error' : undefined}
                disabled={isExtracting || isImproving}
                onChange={handleFileUpload}
              />

              {isExtracting && (
                <WorkspaceStatusNote tone="info" icon={<Loader2 className="h-4 w-4 animate-spin" />} title="Reading document" description="Your current text stays in place until the file is ready." />
              )}
              {uploadError && <WorkspaceStatusNote id="content-file-error" tone="danger" title="Document not opened" description={<>{uploadError} Your current text and review have been kept. Choose another file or continue with your text.</>} />}

              {extractedDocument && (
                <div className="grid gap-2 rounded-lg border bg-card p-3 text-sm sm:grid-cols-3">
                  <div>
                    <p className="text-xs text-muted-foreground">Type</p>
                    <p className="font-semibold uppercase">{extractedDocument.sourceType}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Pages</p>
                    <p className="font-semibold">{extractedDocument.pageCount ?? "N/A"}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Sections</p>
                    <p className="font-semibold">{extractedDocument.chunks.length}</p>
                  </div>
                </div>
              )}

              <WorkspaceTextField
                id="improvement-original-text"
                label="Text to improve"
                disabled={busy}
                value={originalText}
                onChange={(event) => {
                  setOriginalText(event.target.value);
                  setResult(null);
                  setImprovedText("");
                  setExtractedDocument(null);
                  setUploadError("");
                }}
                placeholder="Paste the weak paragraph or section here..."
                className="min-h-[420px] lg:min-h-[520px]"
              />
            </div>
          </Card>

          <Card className="study-card min-w-0 rounded-lg p-6">
            <WorkspaceSectionHeader
              title="Improved text"
              description={`${improvedWordCount.toLocaleString()} improved words ready for review.`}
              actions={
                <>
                <Button variant="outline" size="sm" className="gap-2 bg-card" onClick={handleCopy} disabled={!improvedText.trim()}>
                  <Clipboard size={15} />
                  Copy
                </Button>
                <Button variant="outline" size="sm" className="gap-2 bg-card" onClick={handleDownload} disabled={!improvedText.trim()}>
                  <Download size={15} />
                  Download TXT
                </Button>
                <Button variant="outline" size="sm" className="gap-2 bg-card" onClick={handleExportPdf} disabled={!result}>
                  <FileText size={15} />
                  Review PDF
                </Button>
                <Button size="sm" className="gap-2" onClick={handleExportCleanPdf} disabled={!result}>
                  <FileCheck2 size={15} />
                  Clean PDF
                </Button>
                </>
              }
            />

            <WorkspaceTextField
              id="improvement-edited-text"
              label="Edited text"
              disabled={busy || !result}
              value={improvedText}
              onChange={(event) => setImprovedText(event.target.value)}
              placeholder="Your improved content will appear here..."
              className="min-h-[420px] lg:min-h-[520px]"
            />

            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Button onClick={runPlagiarismCheck} disabled={busy || (!improvedText.trim() && !originalText.trim())} className="gap-2">
                <Highlighter size={16} />
                Check source use
              </Button>
              <Button variant="outline" className="gap-2 bg-card" onClick={runHumanReview} disabled={busy || (!improvedText.trim() && !originalText.trim())}>
                <Wand2 size={16} />
                Polish wording
              </Button>
              <Button variant="outline" className="gap-2 bg-card" onClick={handleImprove} disabled={isExtracting || isImproving || !originalText.trim()}>
                <Sparkles size={16} />
                Improve again
              </Button>
            </div>
          </Card>

          <Card className="study-card min-w-0 rounded-lg p-6 xl:col-span-2">
            <h2 className="text-xl font-semibold">Change review</h2>
            <p className="mt-1 text-sm text-muted-foreground">What changed and what still needs student judgment.</p>

            {!result && (
              <WorkspaceEmptyState
                icon={<Sparkles size={20} />}
                title="Change review will appear here"
                description="Run improvement to see grammar, tone, structure, citation, and clarity notes."
                className="mt-5"
              />
            )}

            {result && (
              <div className="mt-5 space-y-4">
                {result.issues.length > 0 ? (
                  <div className="space-y-3">
                    {result.issues.map((issue) => (
                      <div key={`${issue.category}-${issue.label}`} className={`rounded-lg border p-3 ${categoryStyles[issue.category]}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Badge variant="outline" className="bg-card">
                            {issue.category}
                          </Badge>
                          <Badge variant="outline" className="bg-card capitalize">
                            {issue.severity}
                          </Badge>
                        </div>
                        <p className="mt-3 font-semibold">{issue.label}</p>
                        <p className="mt-1 text-sm leading-6">{issue.detail}</p>
                        <p className="mt-2 text-xs leading-5 opacity-80">{issue.action}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
                    This local pass only checks a limited set of wording patterns; it does not certify academic quality.
                  </div>
                )}

                <Separator />

                <div className="space-y-3">
                  {result.changes.map((change, index) => (
                    <div key={`${change.category}-${index}`} className="rounded-lg border bg-card p-3">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="outline" className="bg-primary/5 text-primary">{change.category}</Badge>
                      </div>
                      <p className="mt-3 text-xs font-medium text-muted-foreground">Before</p>
                      <p className="break-words text-sm">{change.before}</p>
                      <p className="mt-2 text-xs font-medium text-muted-foreground">After</p>
                      <p className="break-words text-sm">{change.after}</p>
                      <p className="mt-2 text-xs leading-5 text-muted-foreground">{change.reason}</p>
                    </div>
                  ))}
                </div>

                {result.warnings.length > 0 && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
                    <p className="font-semibold text-amber-950">Review before submitting</p>
                    <div className="mt-2 space-y-2">
                      {result.warnings.map((warning) => (
                        <p key={warning} className="text-sm leading-6 text-amber-900">{warning}</p>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </Card>
        </section>

        {result && result.comparisons.length > 0 && (
          <section className="mt-8">
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-xl font-semibold">Before / after comparison</h2>
                <p className="text-sm text-muted-foreground">Original and suggested wording for review before using the improved text.</p>
              </div>
              <Badge variant="outline" className="w-fit bg-primary/5 text-primary">
                {result.comparisons.filter((item) => item.changed).length} changed
              </Badge>
            </div>
            <div className="grid gap-3">
              {result.comparisons.slice(0, 8).map((comparison) => (
                <div key={comparison.index} className="grid gap-3 rounded-lg border bg-card p-4 lg:grid-cols-2">
                  <div>
                    <div className="mb-2 flex items-center gap-2">
                      <Badge variant="outline" className="bg-slate-50">Original {comparison.index}</Badge>
                      {!comparison.changed && <Badge variant="outline" className="bg-emerald-50 text-emerald-700">Unchanged</Badge>}
                    </div>
                    <p className="break-words text-sm leading-6 text-foreground/80">{comparison.before || "No matching original sentence."}</p>
                  </div>
                  <div>
                    <div className="mb-2 flex items-center gap-2">
                      <Badge variant="outline" className="bg-primary/5 text-primary">Improved {comparison.index}</Badge>
                    </div>
                    <p className="break-words text-sm leading-6">{comparison.after || "No matching improved sentence."}</p>
                  </div>
                </div>
              ))}
            </div>
            {result.comparisons.length > 8 && (
              <p className="mt-3 text-sm text-muted-foreground">
                Showing the first 8 sentence comparisons. The download includes the complete improved text.
              </p>
            )}
          </section>
        )}

        <section className="mt-8">
          <Card className="study-card rounded-lg p-6">
            <WorkspaceSectionHeader
              title="Recent improvements"
              description="Saved locally in this browser and reused when the exact same text appears again."
              actions={<WorkspaceCountBadge count={recentResults.length} />}
            />

            {recentResults.length === 0 ? (
              <WorkspaceEmptyState
                icon={<PenLine size={20} />}
                title="No saved improvements yet"
                description="Improved sections will appear here after you run the correction tool."
              />
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {recentResults.map((record) => (
                  <SavedWorkCard
                    key={record.id}
                    title={record.issueLabel || record.fileName || "Improved text"}
                    meta={`${record.wordCount.toLocaleString()} words - ${record.runs} run${record.runs === 1 ? "" : "s"}`}
                    status={
                      <Badge variant="outline" className="bg-success-muted text-success-foreground">
                        Saved
                      </Badge>
                    }
                    summary={<p className="line-clamp-2">{record.inputPreview}</p>}
                    actions={
                      <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="gap-2 bg-card"
                        onClick={() => loadSavedImprovement(record)}
                        disabled={busy}
                      >
                        <RotateCcw size={14} />
                        Resume
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="gap-2 bg-card"
                        onClick={() => exportSavedImprovementPdf(record)}
                      >
                        <FileText size={14} />
                        Review PDF
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="gap-2 bg-card"
                        onClick={() => exportSavedCleanImprovementPdf(record)}
                      >
                        <FileCheck2 size={14} />
                        Clean PDF
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="gap-2 bg-card"
                        onClick={() => downloadSavedImprovement(record)}
                      >
                        <FileText size={14} />
                        TXT
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        className="gap-2"
                        onClick={() => checkSavedImprovement(record)}
                      >
                        <Highlighter size={14} />
                        Check source use
                      </Button>
                      </>
                    }
                  />
                ))}
              </div>
            )}
          </Card>
        </section>

        {improvedText.trim() && !busy && (
          <WorkspaceActionDock
            width="wide"
            title="Improved section ready"
            description="Download the annotated correction review or the clean corrected document."
            primaryAction={{
              label: "Clean PDF",
              icon: <FileCheck2 size={16} />,
              onClick: handleExportCleanPdf,
            }}
            secondaryActions={[
              {
                label: "Polish wording",
                icon: <Wand2 size={16} />,
                onClick: runHumanReview,
                variant: "outline",
              },
              {
                label: "Download TXT",
                icon: <Download size={16} />,
                onClick: handleDownload,
                variant: "outline",
              },
              {
                label: "Review PDF",
                icon: <FileText size={16} />,
                onClick: handleExportPdf,
                variant: "outline",
              },
              {
                label: "Check source use",
                icon: <Highlighter size={16} />,
                onClick: runPlagiarismCheck,
                variant: "outline",
              },
            ]}
          />
        )}
      </WorkspacePage>
    </DashboardLayout>
  );
};

const SavedWritingToolDevelopment = import.meta.env.DEV ? React.lazy(() => import('@/components/projects/SavedWritingToolDevelopment')) : null;
const AcademicWritingWorkspace = React.lazy(() => import('@/components/originality/AcademicWritingWorkspace'));
const ContentImprovement = () => {
  const location = useLocation(), { user } = useAuth();
  if (isSavedWritingToolLink(location.search)) {
    if (import.meta.env.DEV && runtimeConfig.projectReviewHistory && !isSupabaseConfigured && SavedWritingToolDevelopment) return <React.Suspense fallback={<p role="status">Opening saved section...</p>}><SavedWritingToolDevelopment key={`${user?.id || 'none'}:${location.search}`} tool="content-improvement"/></React.Suspense>;
    return <DashboardLayout><WorkspacePage><WorkspaceEmptyState title="Saved-section writing unavailable" description="This link belongs to the private local preview. No current draft or pasted text has been substituted." actions={<Button asChild><Link to="/projects">Back to my research work</Link></Button>}/></WorkspacePage></DashboardLayout>;
  }
  if (getRouteToolResultRecordId(location.state) || new URLSearchParams(location.search).get('legacy') === '1') return <ContentImprovementLegacy key={user?.id || 'none'}/>;
  return <React.Suspense fallback={<p role="status">Opening writing review...</p>}><AcademicWritingWorkspace key={`${user?.id || 'none'}:${location.key}`} tool="content-improvement" /></React.Suspense>;
};
export default ContentImprovement;
