import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { WorkspacePage, WorkspacePageHeader } from "@/components/workspace/WorkspacePage";
import {
  DocumentUploadField,
  SavedWorkCard,
  WorkspaceActionDock,
  WorkspaceCountBadge,
  WorkspaceEmptyState,
  WorkspaceMetric,
  WorkspaceSectionHeader,
  WorkspaceStatusNote,
  WorkspaceTextField,
} from "@/components/workspace/WorkspaceWorkflow";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { OperationProgress } from "@/components/ui/operation-progress";
import { SourceComparisonPanel } from "@/components/originality/SourceComparisonPanel";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { runtimeConfig, isSupabaseConfigured } from '@/lib/runtimeConfig';
import { isSavedWritingToolLink } from '@/lib/projectWorkspaceNavigation';
import {
  buildMarkedPlagiarismReport,
  downloadPlagiarismPdf,
  localReviewScope,
  normaliseLocalReview,
  passageReviewLabel,
  type MarkerTone,
  type PlagiarismReport,
} from "@/lib/researchTextMarkers";
import { extractDocumentText, type ExtractedDocumentText } from "@/lib/documentTextExtraction";
import { pdfFlowSummary, PDF_FLOW_NOTICE } from '@/lib/pdfReadingFlow';
import {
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
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileCheck,
  FileText,
  Highlighter,
  Info,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Upload,
  Wand2,
} from "lucide-react";

const demoText = `This chapter presents the background of the study, problem statement, purpose of the study, objectives, research questions, justification and significance of the study. It is against this background that the study sought to assess factors associated with uptake of cervical cancer screening among women of reproductive age. According to Ministry of Health (2023), cervical cancer screening remains an important public health intervention. The findings of the study revealed that knowledge, accessibility and attitude influence service uptake. The researcher recommends that health workers strengthen health education and community sensitization.`;

const toneStyles: Record<MarkerTone, string> = {
  neutral: "border-slate-200 bg-slate-50 text-slate-800",
  common: "border-slate-200 bg-slate-100 text-slate-700",
  moderate: "border-amber-200 bg-amber-50 text-amber-950",
  high: "border-rose-200 bg-rose-50 text-rose-950",
  citation: "border-blue-200 bg-blue-50 text-blue-950",
  missing: "border-rose-200 bg-rose-50 text-rose-950",
};

const toneBadgeStyles: Record<MarkerTone, string> = {
  neutral: "bg-white text-slate-700",
  common: "bg-white text-slate-700",
  moderate: "bg-white text-amber-700",
  high: "bg-white text-rose-700",
  citation: "bg-white text-blue-700",
  missing: "bg-white text-rose-700",
};

const legend = [
  { tone: "common" as MarkerTone, label: "Excluded common wording" },
  { tone: "citation" as MarkerTone, label: "Citation check" },
  { tone: "moderate" as MarkerTone, label: "Review wording" },
  { tone: "high" as MarkerTone, label: "High attention" },
];

const originalitySteps = [
  "Prepare text",
  "Exclude common wording",
  "Mark passages",
  "Save report",
];

const getRouteToolResultRecordId = (state: unknown) => {
  if (!state || typeof state !== "object") return null;
  const candidate = state as { toolResultRecordId?: unknown };
  return typeof candidate.toolResultRecordId === "string" ? candidate.toolResultRecordId : null;
};

const PlagiarismCheckerLegacy = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [documentText, setDocumentText] = useState("");
  const [fileName, setFileName] = useState("");
  const [isChecking, setIsChecking] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [readStage, setReadStage] = useState('Reading document');
  const extractionAttempt = useRef<AbortController | null>(null);
  const [scanProgress, setScanProgress] = useState(0);
  const [scanStage, setScanStage] = useState("Preparing document text");
  const [report, setReport] = useState<PlagiarismReport | null>(null);
  const [extractedDocument, setExtractedDocument] = useState<ExtractedDocumentText | null>(null);
  const [originalFile, setOriginalFile] = useState<File | null>(null);
  const [handoff, setHandoff] = useState<ReviewToolHandoff | null>(null);
  const [recentResults, setRecentResults] = useState<StoredToolResultRecord<"plagiarism-checker">[]>([]);
  const [resultReused, setResultReused] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [saveWarning, setSaveWarning] = useState(false);
  const [reviewMode, setReviewMode] = useState('sources');
  const busy = isChecking || isExtracting;

  const userId = user?.id || "guest";
  const extractionOwner = useRef(userId);
  extractionOwner.current = userId;
  useEffect(() => {
    setIsExtracting(false);
    return () => { extractionAttempt.current?.abort(); extractionAttempt.current = null; };
  }, [userId]);
  const highAttention = useMemo(() => report?.passages.filter((passage) => passage.tone === "high") ?? [], [report]);
  const moderateAttention = useMemo(() => report?.passages.filter((passage) => passage.tone === "moderate") ?? [], [report]);
  const handoffSourceLabel = handoff ? getToolHandoffLabel(handoff.sourceTool) : null;
  const routeToolResultRecordId = useMemo(
    () => getRouteToolResultRecordId(location.state),
    [location.state]
  );

  useEffect(() => {
    listToolResultRecords(userId, "plagiarism-checker")
      .then(setRecentResults)
      .catch((error) => console.error("Failed to load originality history:", error));
  }, [userId]);

  useEffect(() => {
    if (routeToolResultRecordId) return;
    const routeState = isReviewToolHandoff(location.state) && location.state.ownerId === userId ? location.state : null;
    const incoming = routeState ?? loadToolHandoff(userId);
    if (!incoming?.selectedText) return;

    if (routeState) saveToolHandoff(routeState, userId);
    setHandoff(incoming);
    setOriginalFile(null);
    setDocumentText(incoming.selectedText);
    setFileName(incoming.fileName || "handoff-text.txt");
    setExtractedDocument({
      text: incoming.selectedText,
      pageCount: incoming.pageNumber ? 1 : null,
      wordCount: incoming.selectedText.trim().split(/\s+/).filter(Boolean).length,
      characterCount: incoming.selectedText.length,
      sourceType: "text",
      chunks: [
        {
          pageNumber: incoming.pageNumber ?? null,
          sectionTitle: incoming.section || "handoff",
          chapter: incoming.section || "Selected text",
          text: incoming.selectedText,
        },
      ],
    });
    setReport(null);
    setResultReused(false);
  }, [location.state, routeToolResultRecordId, userId]);

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file || busy) return;
    const controller = new AbortController();
    extractionAttempt.current = controller;
    const current = () => extractionAttempt.current === controller && extractionOwner.current === userId;
    setIsExtracting(true);
    setReadStage('Reading document');
    setUploadError("");

    try {
      const extracted = await extractDocumentText(file, { pdfFlowBoundaries: true, signal: controller.signal, onProgress: stage => { if (current()) setReadStage(stage); } });
      if (!current() || controller.signal.aborted) return;
      setDocumentText(extracted.text);
      setExtractedDocument(extracted);
      setOriginalFile(file);
      setFileName(file.name);
      setReport(null);
      setHandoff(null);
      setResultReused(false);
      setSaveWarning(false);
      toast.success(`Extracted ${extracted.wordCount.toLocaleString()} words from ${file.name}`);
    } catch (error) {
      if (!current()) return;
      if (controller.signal.aborted) { toast.info('Document reading cancelled', { description: 'Your current text and review have been kept.' }); return; }
      console.error("Failed to extract document text:", error);
      const message = error instanceof Error ? error.message : "Failed to extract document text";
      setUploadError(message);
      toast.error("Document not opened", { description: "Your current text and review have been kept." });
    } finally {
      input.value = "";
      if (current()) { extractionAttempt.current = null; setIsExtracting(false); }
    }
  };

  const handleCheck = async () => {
    if (busy) return;
    if (!documentText.trim()) {
      toast.error("Paste text or upload a text-based document first");
      return;
    }

    setIsChecking(true);
    setSaveWarning(false);
    setReport(null);
    setResultReused(false);
    setScanProgress(8);
    setScanStage("Preparing the text for a consistent originality check");

    try {
      setScanProgress(18);
      setScanStage("Creating a secure text fingerprint");
      const fingerprint = await createToolTextFingerprint(documentText);
      setScanProgress(34);
      setScanStage("Checking for a saved result from this exact text");
      const reusable = await findReusableToolResult<"plagiarism-checker">({
        userId,
        tool: "plagiarism-checker",
        fingerprint,
      });

      if (reusable.record) {
        setScanProgress(78);
        setScanStage("Restoring the saved local wording review");
        await new Promise((resolve) => setTimeout(resolve, 350));
        await saveToolResult({
          userId,
          tool: "plagiarism-checker",
          fingerprint,
          inputText: documentText,
          result: reusable.record.result,
          fileName: fileName || handoff?.fileName || "document-text.txt",
          sourceContext: handoff,
          reusedFromId: reusable.record.id,
        });
        setReport(normaliseLocalReview(reusable.record.result));
        setScanProgress(100);
        setScanStage("Originality report ready");
        setResultReused(true);
        setRecentResults(await listToolResultRecords(userId, "plagiarism-checker"));
        toast.success("Saved originality report reused for this exact text");
        return;
      }

      setScanProgress(50);
      setScanStage("Excluding standard research structure and common academic wording");
      await new Promise((resolve) => setTimeout(resolve, 350));
      setScanProgress(72);
      setScanStage("Marking passages that need a citation or wording review");
      const markedReport = buildMarkedPlagiarismReport(documentText);
      setScanProgress(88);
      setScanStage("Saving the marked report to the review archive");
      await saveToolResult({
        userId,
        tool: "plagiarism-checker",
        fingerprint,
        inputText: documentText,
        result: markedReport,
        fileName: fileName || handoff?.fileName || "document-text.txt",
        sourceContext: handoff,
      });
      setReport(markedReport);
      setScanProgress(100);
      setScanStage("Originality report ready");
      setRecentResults(await listToolResultRecords(userId, "plagiarism-checker"));
      toast.success("Originality review complete", {
        description: `${markedReport.uncommonFlagCount} wording ${markedReport.uncommonFlagCount === 1 ? "flag" : "flags"} in the passages shown.`,
      });
    } catch (error) {
      console.error("Failed to check or store originality report:", error);
      const markedReport = buildMarkedPlagiarismReport(documentText);
      setReport(markedReport);
      setScanProgress(100);
      setScanStage("Originality report ready");
      setSaveWarning(true);
      toast.error("Local history was unavailable, so a fresh report was created");
    } finally {
      setIsChecking(false);
    }
  };

  const loadDemo = () => {
    if (busy) return;
    setUploadError("");
    setSaveWarning(false);
    setOriginalFile(null);
    setDocumentText(demoText);
    setFileName("demo-research-extract.txt");
    setHandoff(null);
    setResultReused(false);
    setExtractedDocument({
      text: demoText,
      pageCount: 1,
      wordCount: demoText.trim().split(/\s+/).length,
      characterCount: demoText.length,
      sourceType: "text",
      chunks: [
        {
          pageNumber: 1,
          sectionTitle: "introduction",
          chapter: "Chapter One",
          text: demoText,
        },
      ],
    });
    setReport(null);
  };

  const buildImprovementHandoff = (
    passage: PlagiarismReport["passages"][number],
    baseFileName: string,
    baseHandoff?: ReviewToolHandoff | null
  ): ReviewToolHandoff => {
    return {
      sourceTool: "plagiarism-checker",
      ownerId: userId,
      projectSection: baseHandoff?.projectSection,
      fileName: baseFileName || "flagged-passage.txt",
      documentType: baseHandoff?.documentType,
      section: baseHandoff?.section ? `${baseHandoff.section} - ${passage.location}` : passage.location,
      selectedText: passage.text,
      issueLabel: baseHandoff?.issueLabel ? `${passage.label} from ${baseHandoff.issueLabel}` : passage.label,
      pageNumber: null,
    };
  };

  const improveFlaggedPassage = (passage: PlagiarismReport["passages"][number]) => {
    const handoffPayload = buildImprovementHandoff(passage, fileName || "flagged-passage.txt", handoff);
    saveToolHandoff(handoffPayload, userId);
    navigate("/content-improvement", { state: handoffPayload });
  };

  const humanReviewFlaggedPassage = (passage: PlagiarismReport["passages"][number]) => {
    const handoffPayload = buildImprovementHandoff(passage, fileName || "flagged-passage.txt", handoff);
    saveToolHandoff(handoffPayload, userId);
    navigate("/humanizer", { state: handoffPayload });
  };

  const loadSavedOriginalityCheck = React.useCallback((record: StoredToolResultRecord<"plagiarism-checker">) => {
    setUploadError("");
    setSaveWarning(false);
    setOriginalFile(null);
    const inputText = record.inputText || record.inputPreview;
    setDocumentText(inputText);
    setFileName(record.fileName || "saved-originality-check.txt");
    setReport(normaliseLocalReview(record.result));
    setHandoff(record.sourceContext ?? null);
    setResultReused(true);
    setScanProgress(100);
    setExtractedDocument({
      text: inputText,
      pageCount: record.pageNumber ? 1 : null,
      wordCount: record.wordCount,
      characterCount: record.characterCount,
      sourceType: "text",
      chunks: [
        {
          pageNumber: record.pageNumber ?? null,
          sectionTitle: record.section || "saved check",
          chapter: record.section || "Saved originality check",
          text: inputText,
        },
      ],
    });
    toast.success("Saved originality report opened");
  }, []);

  useEffect(() => {
    if (!routeToolResultRecordId) return;

    let cancelled = false;
    getToolResultRecord<"plagiarism-checker">(routeToolResultRecordId)
      .then((record) => {
        if (cancelled || !record || record.userId !== userId) return;
        loadSavedOriginalityCheck(record);
      })
      .catch((error) => console.error("Failed to restore saved originality check:", error));

    return () => {
      cancelled = true;
    };
  }, [routeToolResultRecordId, userId, loadSavedOriginalityCheck]);

  const improveSavedOriginalityFlag = (record: StoredToolResultRecord<"plagiarism-checker">) => {
    const passage = normaliseLocalReview(record.result).passages.find((item) => item.tone !== "common" && item.tone !== "neutral");
    if (!passage) {
      toast.info("No flagged passage is available in this saved sample.");
      return;
    }

    const handoffPayload = buildImprovementHandoff(
      passage,
      record.fileName || "saved-originality-flag.txt",
      record.sourceContext
    );
    saveToolHandoff(handoffPayload, userId);
    navigate("/content-improvement", { state: handoffPayload });
  };

  const humanReviewSavedOriginalityFlag = (record: StoredToolResultRecord<"plagiarism-checker">) => {
    const passage = normaliseLocalReview(record.result).passages.find((item) => item.tone !== "common" && item.tone !== "neutral");
    if (!passage) {
      toast.info("No flagged passage is available in this saved sample.");
      return;
    }

    const handoffPayload = buildImprovementHandoff(
      passage,
      record.fileName || "saved-originality-flag.txt",
      record.sourceContext
    );
    saveToolHandoff(handoffPayload, userId);
    navigate("/humanizer", { state: handoffPayload });
  };

  return (
    <DashboardLayout>
      <WorkspacePage dockPadding={report ? "standard" : "none"}>
        <WorkspacePageHeader
          eyebrow="Originality review"
          tone="danger"
          icon={<ShieldCheck size={14} />}
          title="Check source use"
          description="Compare supplied sources or review wording and citation cues."
          actions={
            <>
              <Button onClick={loadDemo} disabled={busy} variant="outline" className="gap-2 bg-card">
                <Highlighter size={16} />
                Load demo text
              </Button>
              <Button asChild className="gap-2">
                <Link to="/document-analysis">
                  Marking-guide analysis
                  <FileCheck size={16} />
                </Link>
              </Button>
            </>
          }
          aside={(reviewMode === 'wording' || handoff) ?
            <>
            {reviewMode === 'wording' && <>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-success-muted text-success shadow-sm">
                <ShieldCheck size={22} />
              </div>
              <div>
                <h2 className="font-semibold">Marker legend</h2>
                <p className="text-sm text-muted-foreground">Consistent review colors across every report.</p>
              </div>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
              {legend.map((item) => (
                <div key={item.tone} className={`rounded-lg border px-3 py-2 text-sm ${toneStyles[item.tone]}`}>
                  {item.label}
                </div>
              ))}
            </div>
            </>}
            {handoff && (
              <div className="mt-5 rounded-lg border bg-muted/40 p-4">
                <p className="text-sm font-semibold">Current source</p>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  Checking text sent from {handoffSourceLabel}
                  {handoff.issueLabel ? ` for ${handoff.issueLabel}` : ""}.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {handoff.fileName && <Badge variant="outline" className="max-w-full truncate bg-card">{handoff.fileName}</Badge>}
                  {handoff.documentType && <Badge variant="outline" className="bg-card">{handoff.documentType}</Badge>}
                  {handoff.section && <Badge variant="outline" className="max-w-full truncate bg-card">{handoff.section}</Badge>}
                </div>
                {handoff.sourceTool !== "plagiarism-checker" && (
                  <Button asChild variant="outline" size="sm" className="mt-4 gap-2 bg-card">
                    <Link to={getToolHandoffRoute(handoff.sourceTool)} state={handoff}>
                      Return to {handoffSourceLabel}
                      <ArrowRight size={14} />
                    </Link>
                  </Button>
                )}
              </div>
            )}
            </> : undefined
          }
        >
          <div className="mt-4 grid gap-2 text-sm leading-6 text-muted-foreground">
            <p>{reviewMode === 'wording' ? localReviewScope : 'Compare readable text with source files you supply. Internet and publication databases are not searched.'}</p>
            <p className="rounded-lg border bg-muted/40 px-3 py-2 text-foreground/75">
              {reviewMode === 'wording' ? 'Recognised research structure is excluded from wording-review attention.' : 'Only matching words in the supplied source text contribute to similarity. Exclusion settings are shown with the result.'}
            </p>
          </div>
        </WorkspacePageHeader>

        <div role="group" aria-label="Review type" className="mt-5 grid w-full max-w-md grid-cols-2 gap-1 rounded-md bg-muted p-1">
          <Button type="button" variant={reviewMode === 'sources' ? 'secondary' : 'ghost'} aria-pressed={reviewMode === 'sources'} className="min-h-10 whitespace-normal" onClick={() => setReviewMode('sources')}>Source comparison</Button>
          <Button type="button" variant={reviewMode === 'wording' ? 'secondary' : 'ghost'} aria-pressed={reviewMode === 'wording'} className="min-h-10 whitespace-normal" onClick={() => setReviewMode('wording')}>Wording review</Button>
        </div>

        <section className="mt-8 grid items-start gap-5 lg:grid-cols-[0.88fr_1.12fr]">
          <Card className="study-card animate-fade-up rounded-lg p-6 [animation-delay:120ms]">
            <WorkspaceSectionHeader
              title="1. Add text to scan"
              description="Paste text or upload a text-based file."
              icon={<Upload size={18} />}
            />

            <div className="space-y-5">
              <DocumentUploadField
                id="document-upload"
                label="Research document"
                prompt="Upload PDF, DOCX, or TXT"
                description="The extracted text will be placed in the scanning area below."
                accept=".txt,.docx,.pdf"
                fileName={fileName}
                errorId={uploadError ? 'plagiarism-file-error' : undefined}
                disabled={isChecking || isExtracting}
                onChange={handleFileUpload}
              />

              {isExtracting && (
                <div className="space-y-2">
                  <WorkspaceStatusNote tone="info" icon={<Loader2 className="h-4 w-4 animate-spin" />} title={readStage} description="Your current text stays in place until the file is ready." />
                  <Button type="button" variant="outline" onClick={() => extractionAttempt.current?.abort()}>Cancel reading</Button>
                </div>
              )}
              {uploadError && <WorkspaceStatusNote id="plagiarism-file-error" tone="danger" title="Document not opened" description={<>{uploadError} Your current text and review have been kept. Choose another file or continue with your text.</>} />}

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
                    <p className="text-xs text-muted-foreground">Words</p>
                    <p className="font-semibold">{extractedDocument.wordCount.toLocaleString()}</p>
                  </div>
                </div>
              )}

              {extractedDocument?.coverage && (
                <WorkspaceStatusNote
                  tone={extractedDocument.coverage.completeTextLayer ? "info" : "warning"}
                  title={`Readable PDF text: ${extractedDocument.coverage.textPages} of ${extractedDocument.coverage.totalPages} pages`}
                  description={<>
                    {extractedDocument.coverage.noReadableTextPages.length > 0 && <p>
                      No readable text on pages {extractedDocument.coverage.noReadableTextPages.join(", ")}. These pages are not checked.
                    </p>}
                    {extractedDocument.coverage.failedPages.length > 0 && <p>
                      Pages {extractedDocument.coverage.failedPages.join(", ")} could not be read and are not checked.
                    </p>}
                    <p>Embedded text only. Text within images is not checked; OCR has not been run.</p>
                  </>}
                />
              )}
              {!!extractedDocument?.pdfPages && pdfFlowSummary(extractedDocument.pdfPages)?.flaggedPages.length > 0 && <WorkspaceStatusNote tone="warning" title="PDF reading order needs review"
                description={<>Pages {pdfFlowSummary(extractedDocument.pdfPages)!.flaggedPages.map(page => page.pageNumber).join(', ')}. {PDF_FLOW_NOTICE}</>} />}

                <WorkspaceTextField
                  id="document-text"
                  label="Text to review"
                  value={documentText}
                  onChange={(event) => {
                    setDocumentText(event.target.value);
                    setReport(null);
                    setResultReused(false);
                    setExtractedDocument(null);
                    setOriginalFile(null);
                    setFileName('Edited manuscript text');
                    setHandoff(null);
                    setUploadError("");
                  }}
                  placeholder="Paste your research text here..."
                  className="min-h-[420px] lg:min-h-[560px]"
                  disabled={isChecking || isExtracting}
                />

              <Button hidden={reviewMode !== 'wording'} onClick={handleCheck} disabled={isChecking || isExtracting || !documentText.trim()} size="lg" className={reviewMode === 'wording' ? 'w-full gap-2' : 'hidden'}>
                {isChecking ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Building marked report
                  </>
                ) : (
                  <>
                    <Highlighter size={16} />
                    Check and mark text
                  </>
                )}
              </Button>
            </div>
          </Card>

          <Card hidden={reviewMode !== 'sources'} className={reviewMode === 'sources' ? 'study-card min-w-0 rounded-lg p-6' : 'hidden'}>
            <SourceComparisonPanel text={documentText} fileName={fileName} extracted={extractedDocument} originalFile={originalFile} disabled={busy || reviewMode !== 'sources'} onRestore={input => {
              setDocumentText(input.text); setFileName(input.fileName); setExtractedDocument(input.extracted); setOriginalFile(input.originalFile);
              setHandoff(null); setReport(null); setResultReused(false); setUploadError(''); setSaveWarning(false);
            }} />
          </Card>
          <Card hidden={reviewMode !== 'wording'} className={reviewMode === 'wording' ? 'study-card min-w-0 rounded-lg p-6' : 'hidden'}>
            <WorkspaceSectionHeader
              title="2. Wording review report"
              description="A PDF-ready report with color-coded passages and actions."
              actions={report && (
                <Button
                  variant="outline"
                  size="sm"
                  className="w-fit gap-2 bg-card"
                  onClick={() => downloadPlagiarismPdf(report, fileName || "document-text", user?.name || user?.email)}
                >
                  <Download size={15} />
                  Export PDF
                </Button>
              )}
            />

            {isChecking && (
              <OperationProgress
                title="Building the originality report"
                stage={scanStage}
                value={scanProgress}
                steps={originalitySteps}
              />
            )}

            {!isChecking && !report && (
              <WorkspaceEmptyState
                tone="danger"
                icon={<FileText size={22} />}
                title="Marked output will appear here"
                description="Red and amber passages deserve attention. Grey passages are normal research language and should not distract students."
              />
            )}

            {report && (
              <div className="space-y-5">
                <WorkspaceStatusNote tone={saveWarning ? "warning" : "success"} title={saveWarning ? "Saved copy not confirmed" : resultReused ? "Saved review opened" : "Saved in this browser"} description={saveWarning ? "Your result is available here. Download a copy before leaving this page." : "This review is available in My research work on this device."} />

                <div className="grid gap-3 sm:grid-cols-3">
                  <WorkspaceMetric label="Passages shown" value={report.passages.length} />
                  <WorkspaceMetric label="Wording flags" value={report.uncommonFlagCount} tone="danger" />
                  <WorkspaceMetric label="Citation checks" value={report.passages.filter(passage => passage.tone === 'citation').length} />
                </div>
                <Alert><Info className="h-4 w-4" /><AlertTitle>Review scope</AlertTitle><AlertDescription>{localReviewScope} Passage numbers are not document page or paragraph numbers.</AlertDescription></Alert>

                <div className="rounded-lg border bg-card p-4">
                  <p className="mb-3 font-semibold">Review groups</p>
                  <div className="grid gap-3 md:grid-cols-2">
                    {report.matchGroups.map((group) => (
                      <div key={group.label} className={`rounded-md border p-3 ${toneStyles[group.tone]}`}>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-semibold">{group.count} {group.label}</p>
                            <p className="mt-1 text-xs leading-5 opacity-80">{group.description}</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <Alert className="border-blue-200 bg-blue-50">
                  <Info className="h-4 w-4 text-blue-700" />
                  <AlertTitle className="text-blue-950">Smart marking rule</AlertTitle>
                  <AlertDescription className="text-blue-900">
                    Ordinary research words like methodology, objectives, sample size, ethical considerations, and references are treated as neutral by default.
                  </AlertDescription>
                </Alert>

                {(highAttention.length > 0 || moderateAttention.length > 0) && (
                  <div className="rounded-lg border bg-card p-4">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="h-5 w-5 text-amber-600" />
                      <p className="font-semibold">Priority review</p>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {highAttention.length} high attention passage{highAttention.length === 1 ? "" : "s"} and {moderateAttention.length} wording review{moderateAttention.length === 1 ? "" : "s"} found.
                    </p>
                  </div>
                )}

                <div className="space-y-3">
                  {report.passages.map((passage) => (
                    <div key={passage.id} className={`rounded-lg border p-4 ${toneStyles[passage.tone]}`}>
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold">{passage.label}</p>
                            <Badge variant="outline" className={toneBadgeStyles[passage.tone]}>
                              {passageReviewLabel(passage.tone)}
                            </Badge>
                          </div>
                          <p className="mt-2 text-sm leading-6">{passage.text}</p>
                          <p className="mt-2 text-xs leading-5 opacity-80">{passage.reason}</p>
                        </div>
                        <Badge variant="outline" className="shrink-0 bg-card">
                          {passage.location}
                        </Badge>
                      </div>
                      {passage.tone !== "common" && passage.tone !== "neutral" && (
                        <div className="mt-3 flex flex-col gap-3 rounded-md bg-card p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                          <span>
                            <strong>Action:</strong> {passage.suggestion}
                          </span>
                          <div className="flex shrink-0 flex-wrap gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="bg-card"
                              onClick={() => humanReviewFlaggedPassage(passage)}
                            >
                              <Wand2 className="mr-1 h-3.5 w-3.5" />
                              Human review
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="bg-card"
                              onClick={() => improveFlaggedPassage(passage)}
                            >
                              Improve flagged passage
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {report.uncommonFlagCount === 0 && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                      <p className="font-semibold">No wording flags in the passages shown</p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </Card>
        </section>

        <section hidden={reviewMode !== 'wording'} className={reviewMode === 'wording' ? 'mt-8' : 'hidden'}>
          <Card className="study-card rounded-lg p-6">
            <WorkspaceSectionHeader
              title="Recent originality checks"
              description="Saved locally in this browser and reused when the exact same text is checked again."
              actions={<WorkspaceCountBadge count={recentResults.length} />}
            />

            {recentResults.length === 0 ? (
              <WorkspaceEmptyState
                icon={<ShieldCheck size={20} />}
                title="No saved originality checks yet"
                description="Originality reports will appear here after you run a check."
              />
            ) : (
              <div className="grid min-w-0 gap-3 md:grid-cols-2">
                {recentResults.map((record) => (
                  <SavedWorkCard
                    key={record.id}
                    title={record.issueLabel || record.fileName || "Originality check"}
                    meta={`${record.wordCount.toLocaleString()} words - ${record.runs} run${record.runs === 1 ? "" : "s"}`}
                    status={
                      <Badge variant="outline" className="bg-success-muted text-success-foreground">
                        {record.result.uncommonFlagCount} wording flags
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
                        onClick={() => loadSavedOriginalityCheck(record)}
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
                        onClick={() => downloadPlagiarismPdf(record.result, record.fileName || "saved-originality-check", user?.name || user?.email)}
                      >
                        <Download size={14} />
                        Export PDF
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        className="gap-2"
                        onClick={() => improveSavedOriginalityFlag(record)}
                      >
                        <ArrowRight size={14} />
                        Improve flag
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="gap-2 bg-card"
                        onClick={() => humanReviewSavedOriginalityFlag(record)}
                      >
                        <Wand2 size={14} />
                        Human review
                      </Button>
                      </>
                    }
                  />
                ))}
              </div>
            )}
          </Card>
        </section>

        {report && !busy && reviewMode === 'wording' && (
          <WorkspaceActionDock
            title="Source-use review ready"
            description={`${report.uncommonFlagCount} wording flag${report.uncommonFlagCount === 1 ? "" : "s"} in the passages shown.`}
            primaryAction={{
              label: "Export review PDF",
              icon: <Download size={16} />,
              onClick: () => downloadPlagiarismPdf(report, fileName || "document-text", user?.name || user?.email),
            }}
          />
        )}
      </WorkspacePage>
    </DashboardLayout>
  );
};

const SavedSourceUseDevelopment = import.meta.env.DEV ? React.lazy(() => import('@/components/projects/SavedSourceUseDevelopment')) : null;
const PlagiarismChecker = () => {
  const location = useLocation(), { user } = useAuth();
  if (isSavedWritingToolLink(location.search)) {
    if (import.meta.env.DEV && runtimeConfig.projectReviewHistory && !isSupabaseConfigured && SavedSourceUseDevelopment) return <React.Suspense fallback={<p role="status">Opening saved source use...</p>}><SavedSourceUseDevelopment key={`${user?.id || 'none'}:${location.search}`}/></React.Suspense>;
    return <DashboardLayout><WorkspacePage><WorkspaceEmptyState title="Saved source-use review unavailable" description="This link belongs to the private local preview. No current draft or unrelated pasted text has been substituted." actions={<Button asChild><Link to="/projects">Back to my research work</Link></Button>}/></WorkspacePage></DashboardLayout>;
  }
  return <PlagiarismCheckerLegacy key={user?.id || 'none'}/>;
};
export default PlagiarismChecker;
