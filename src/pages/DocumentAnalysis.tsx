import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { documentDeletionEnabled } from '@/lib/researchRetention';
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { readPrivateResearchFile } from "@/lib/privateResearchStorage";
import { getDocumentMarkingGuide, markingGuideAdaptation } from "@/data/markingGuide";
import { Progress } from "@/components/ui/progress";
import { OperationProgress } from "@/components/ui/operation-progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { ProjectWorkspaceNav } from "@/components/projects/ProjectWorkspaceNav";
import { runtimeConfig, isSupabaseConfigured } from '@/lib/runtimeConfig';
import { projectReviewRouteId } from "@/lib/projectWorkspaceNavigation";
import { WorkspacePage } from "@/components/workspace/WorkspacePage";
import {
  DocumentUploadField,
  SavedWorkCard,
  WorkspaceActionDock,
  WorkspaceEmptyState,
  WorkspaceSectionHeader,
  WorkspaceStatusNote,
  WorkspaceTextField,
} from "@/components/workspace/WorkspaceWorkflow";
import { analyzeDocument, type AnalysisResult } from "@/utils/documentAnalysis";
import { STRUCTURAL_ENGINE_VERSION } from '@/utils/documentAnalysis/structuralEvidence';
import { useAuth } from "@/contexts/AuthContext";
import { useProjects } from "@/contexts/ProjectContext";
import { isMatchingProposalSource, projectReviewText } from "@/lib/projectReviewText";
import { captureProjectSection, sectionContainsQuotedEvidence, type ProjectReviewSource } from '@/lib/projectCorrection';
import { writingSections } from '@/lib/projectWritingFlow';
import { DocumentChecklist, reviewPassage, savedCheckTitle } from '@/components/DocumentChecklist';
import { markingAllocation, gradingExportAllowed } from '@/lib/markingPresentation';
import { extractDocumentText } from "@/lib/documentTextExtraction";
import {
  ANALYSIS_ENGINE_VERSION,
  createDocumentFingerprint,
  findReusableAnalysis,
  getAnalysisRecord,
  listAnalysisRecords,
  saveAnalysisRecord,
  setAnalysisDocumentRetention,
  deleteAnalysisRecord,
  type StoredAnalysisRecord,
} from "@/lib/documentAnalysisStore";
import { downloadMarkedAnalysisPdf, sampleAnalysisEvidence } from "@/lib/researchTextMarkers";
import {
  getToolHandoffLabel,
  getToolHandoffRoute,
  isReviewToolHandoff,
  saveToolHandoff,
  type ReviewToolHandoff,
} from "@/lib/toolHandoff";
import { toast } from "sonner";
import {
  ArrowRight,
  ClipboardPaste,
  ClipboardCheck,
  Info,
  ListChecks,
  Loader2,
  Download,
  RotateCcw,
  Upload,
  Presentation,
} from "lucide-react";

const reportSections = [
  { value: "full", label: "Full report" },
  { value: "preliminary", label: "Preliminary pages" },
  { value: "introduction", label: "Introduction" },
  { value: "literature", label: "Literature review" },
  { value: "methodology", label: "Methodology" },
  { value: "results", label: "Results / findings" },
  { value: "discussion", label: "Discussion and conclusion" },
  { value: "references", label: "References" },
  { value: "appendices", label: "Appendices" },
];

const proposalSections = [
  { value: "full", label: "Full proposal" },
  { value: "preliminary", label: "Preliminary pages" },
  { value: "introduction", label: "Chapter one: Introduction" },
  { value: "literature", label: "Chapter two: Literature review" },
  { value: "methodology", label: "Chapter three: Methodology" },
  { value: "references", label: "References" },
  { value: "appendices", label: "Appendices" },
];

const analysisSteps = [
  "Read document",
  "Check saved work",
  "Apply marking guide",
  "Save result",
];

type MarkingCriterion = NonNullable<AnalysisResult["rubricScore"]>["sections"][number]["criteria"][number];

const getRouteAnalysisRecordId = (state: unknown) => {
  if (!state || typeof state !== "object") return null;
  const candidate = state as { documentAnalysisRecordId?: unknown };
  return typeof candidate.documentAnalysisRecordId === "string" ? candidate.documentAnalysisRecordId : null;
};

const textFileNameFrom = (fileName?: string) => {
  const baseName = fileName?.trim()
    ? fileName.replace(/\.[a-z0-9]+$/i, "")
    : "pasted-marking-guide-text";

  return `${baseName.slice(0, 90)}.txt`;
};

const inferSectionFromHandoff = (handoff: ReviewToolHandoff) => {
  const haystack = `${handoff.section || ""} ${handoff.issueLabel || ""} ${handoff.selectedText.slice(0, 600)}`.toLowerCase();
  if (/preliminary|title page|contents|abstract|acronym|definition/.test(haystack)) return "preliminary";
  if (/chapter\s*(one|1)|introduction|background|problem|objective|question|justification|significance/.test(haystack)) return "introduction";
  if (/chapter\s*(two|2)|literature|framework/.test(haystack)) return "literature";
  if (/chapter\s*(three|3)|methodology|method|sampling|population|ethic|variable/.test(haystack)) return "methodology";
  if (/chapter\s*(four|4)|result|finding|table|figure/.test(haystack)) return "results";
  if (/chapter\s*(five|5)|discussion|conclusion|recommendation|practice/.test(haystack)) return "discussion";
  if (/reference|bibliography|citation/.test(haystack)) return "references";
  if (/appendix|appendices|consent|questionnaire|approval|map/.test(haystack)) return "appendices";
  return "full";
};

const DocumentAnalysisLegacy = () => {
  const { user } = useAuth();
  const { projects, isLoading: projectsLoading, readSavedProject, loadError: projectsLoadError } = useProjects();
  const userId = user?.id || 'guest';
  const navigate = useNavigate();
  const location = useLocation();
  const [file, setFile] = useState<File | null>(null);
  const [inputMode, setInputMode] = useState<'upload' | 'paste'>('upload');
  const [fileText, setFileText] = useState('');
  const [manualText, setManualText] = useState("");
  const [manualFileName, setManualFileName] = useState("pasted-marking-guide-text.txt");
  const [handoff, setHandoff] = useState<ReviewToolHandoff | null>(null);
  const [documentType, setDocumentType] = useState<"proposal" | "report">(() => new URLSearchParams(location.search).get('type') === 'proposal' ? 'proposal' : 'report');
  const [component, setComponent] = useState(() => {
    const params = new URLSearchParams(location.search);
    const options = params.get('type') === 'proposal' ? proposalSections : reportSections;
    const part = params.get('part');
    return options.some(option => option.value === part) ? part! : 'full';
  });
  const [analysisStatus, setAnalysisStatus] = useState<"idle" | "analyzing" | "complete" | "error">("idle");
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [activeRecord, setActiveRecord] = useState<StoredAnalysisRecord | null>(null);
  const [preparingSlides, setPreparingSlides] = useState(false);
  const [recentRecords, setRecentRecords] = useState<StoredAnalysisRecord[]>([]);
  const [resultReused, setResultReused] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [analysisStage, setAnalysisStage] = useState("Preparing document");
  const [analysisError, setAnalysisError] = useState("");
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const uploadSequence = useRef(0);
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const [keepDocument, setKeepDocument] = useState(false);
  const [retentionBusy, setRetentionBusy] = useState(false);
  const [projectReviewNotice, setProjectReviewNotice] = useState("");
  const [projectSource, setProjectSource] = useState<ProjectReviewSource | undefined>();
  const processedProjectReview = useRef("");

  useEffect(() => {
    const sequence = uploadSequence;
    sequence.current++;
    setIsReadingFile(false);
    setAnalysisStatus('idle');
    setUploadError("");
    return () => { sequence.current++; };
  }, [user?.id, location.key]);

  useEffect(() => {
    if (!result || analysisStatus !== 'complete') return;
    const frame = requestAnimationFrame(() => {
      resultsHeading.current?.focus({ preventScroll: true });
      resultsHeading.current?.scrollIntoView({ block: 'start' });
    });
    return () => cancelAnimationFrame(frame);
  }, [analysisStatus, result]);

  const sectionOptions = documentType === "report" ? reportSections : proposalSections;
  const currentGuide = useMemo(() => getDocumentMarkingGuide(documentType), [documentType]);
  const currentGuideTotal = currentGuide.reduce((total, section) => total + section.marks, 0);
  const methodologyMarks = currentGuide.find(section => section.id === 'methodology')?.marks ?? 0;
  const scorePercent = useMemo(() => {
    if (!result || !result.totalGuidelines) return 0;
    return Math.round((result.matchedGuidelines / result.totalGuidelines) * 100);
  }, [result]);
  const markedEvidence = useMemo(() => (result ? sampleAnalysisEvidence(result).slice(0, 5) : []), [result]);
  const structural = result?.rubricScore?.assessmentMode === 'structural';
  const allocation = result?.rubricScore ? markingAllocation(result.rubricScore) : null;
  const incomplete = structural || Boolean(result?.rubricScore?.provisional || allocation?.pending);
  const routeAnalysisRecordId = useMemo(() => getRouteAnalysisRecordId(location.state), [location.state]);
  const routeProjectReviewId = routeAnalysisRecordId ? null : projectReviewRouteId(location.search, location.state);
  const busy = isReadingFile || analysisStatus === 'analyzing' || preparingSlides
    || Boolean(routeProjectReviewId && projectsLoading && !processedProjectReview.current);
  const isPaste = inputMode === 'paste';
  const activeProjectSource = isPaste ? projectSource : undefined;
  const reviewProject = projects.find(project => project.id === activeProjectSource?.projectId && project.userId === user?.id);
  const handoffSourceLabel = handoff ? getToolHandoffLabel(handoff.sourceTool) : null;
  const hasManualText = manualText.trim().length > 0;
  const earlierEngineResult = Boolean(activeRecord && (activeRecord.engineVersion ?? 0) < ANALYSIS_ENGINE_VERSION);

  const resetCheck = () => {
    uploadSequence.current++;
    setUploadError('');
    setAnalysisError('');
    setResult(null);
    setActiveRecord(null);
    setResultReused(false);
    setAnalysisStatus('idle');
    setAnalysisProgress(0);
    setAnalysisStage('Preparing document');
    setKeepDocument(false);
  };

  const exportMarkingGuideReport = () => {
    if (!result) return;
    try { downloadMarkedAnalysisPdf(
      result,
      documentType,
      component,
      activeRecord?.fileName || (isPaste ? manualFileName : file?.name) || "document",
      user?.name || user?.email,
      earlierEngineResult,
      { reviewId: activeRecord?.id, savedAt: activeRecord?.createdAt, projectRevision: activeRecord?.projectSource?.updatedAt }
    ); } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'The PDF could not be prepared. Your saved review is unchanged.'); }
  };

  const sendCriterionToImprovement = async (
    sectionTitle: string,
    criterion: MarkingCriterion,
    sourceRecord?: StoredAnalysisRecord | null
  ) => {
    const request = uploadSequence.current;
    const baseRecord = sourceRecord ?? activeRecord;
    const passage = reviewPassage(criterion, baseRecord?.result.rubricScore?.assessmentMode === 'structural');
    if (!passage) {
      toast.info('No passage was identified to improve. Add the missing text to your document, or paste the relevant section into Improve my writing.');
      return;
    }
    const savedSource = baseRecord?.projectSource;
    if (savedSource) {
      try {
        const project = await readSavedProject(savedSource.projectId);
        if (request !== uploadSequence.current) return;
        if (!project || project.userId !== savedSource.ownerId || project.updatedAt !== savedSource.updatedAt) throw new Error('This review describes an earlier saved version. Open the manuscript and review the latest section instead.');
        const guideSection = baseRecord.result.rubricScore?.sections.find(section => section.title === sectionTitle)?.id;
        const section = ({ preliminary: 'preliminaryPages', introduction: 'chapter1', literature: 'chapter2', methodology: 'chapter3', results: 'chapter4', discussion: 'chapter5', references: 'references', appendices: 'appendices' } as Record<string, string>)[guideSection || ''];
        const candidates = [];
        for (const [component] of writingSections(project.type, section || '')) {
          try {
            const candidate = await captureProjectSection(project, userId, section, String(component));
            if (sectionContainsQuotedEvidence(candidate.text, passage)) candidates.push(candidate);
          } catch { /* Rich sections must be edited without flattening them. */ }
        }
        if (request !== uploadSequence.current) return;
        if (candidates.length !== 1) throw new Error('This excerpt cannot be linked to one plain-text saved section. Open it in the manuscript to preserve its structure.');
        const captured = candidates[0];
        const payload: ReviewToolHandoff = { sourceTool: 'document-analysis', ownerId: userId, projectSection: captured.source, selectedText: captured.text, section: `${section} / ${captured.source.component}`, fileName: project.title, documentType: project.type, issueLabel: criterion.label };
        saveToolHandoff(payload, userId); navigate('/content-improvement', { state: payload }); return;
      } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'The saved section could not be checked.'); return; }
    }
    const handoffPayload: ReviewToolHandoff = {
      ownerId: userId,
      sourceTool: "document-analysis",
      fileName: baseRecord?.fileName || (isPaste ? manualFileName : file?.name),
      documentType: baseRecord?.documentType || documentType,
      section: sectionTitle,
      selectedText: passage,
      issueLabel: criterion.label,
      pageNumber: criterion.pageNumber,
    };
    saveToolHandoff(handoffPayload, userId);
    navigate("/content-improvement", { state: handoffPayload });
  };

  const improveCriterion = (sectionTitle: string, criterion: MarkingCriterion) => {
    sendCriterionToImprovement(sectionTitle, criterion);
  };

  // One restore path for dashboard links, the review archive and in-page Resume.
  // Commit a complete input/result pair only after the requested copy is ready.
  const restoreStoredAnalysisRecord = useCallback(async (id: string) => {
    const request = ++uploadSequence.current;
    setIsReadingFile(true);
    setUploadError('');
    try {
      const record = await getAnalysisRecord(id, userId);
      if (request !== uploadSequence.current) return;
      if (!record || record.userId !== userId || (record.projectSource && record.projectSource.ownerId !== userId)) {
        throw new Error('This saved check is unavailable for your account in this browser.');
      }
      const blob = await readPrivateResearchFile(record);
      if (request !== uploadSequence.current) return;
      const asText = record.fileType.startsWith('text/plain') &&
        (record.fileName === 'pasted-marking-guide-text.txt' || Boolean(record.projectSource));
      const text = asText ? await blob.text() : '';
      if (request !== uploadSequence.current) return;
      setInputMode(asText ? 'paste' : 'upload');
      setFile(asText ? null : new File([blob], record.fileName, {
        type: record.fileType, lastModified: record.fileLastModified,
      }));
      setFileText('');
      setManualText(text);
      setManualFileName(asText ? textFileNameFrom(record.fileName) : textFileNameFrom());
      setHandoff(null);
      setProjectSource(asText ? record.projectSource : undefined);
      setProjectReviewNotice(asText && record.projectSource ? 'Saved project snapshot. Open the project to check its latest version.' : '');
      setDocumentType(record.documentType);
      setComponent(record.component);
      setResult(record.result);
      setActiveRecord(record);
      setKeepDocument(Boolean(record.keepDocument));
      setResultReused(true);
      setAnalysisError('');
      setAnalysisStatus('complete');
    } catch (error) {
      if (request !== uploadSequence.current) return;
      const message = error instanceof Error ? error.message : 'This saved check could not be opened.';
      setUploadError(message);
      toast.error(message);
    } finally {
      if (request === uploadSequence.current) setIsReadingFile(false);
    }
  }, [userId]);

  const updateRetention = async (record: StoredAnalysisRecord) => {
    setRetentionBusy(true);
    try {
      const updated = await setAnalysisDocumentRetention(record.id, user?.id || 'guest', !record.keepDocument);
      setRecentRecords(current => current.map(item => item.id === updated.id ? updated : item));
      if (activeRecord?.id === updated.id) { setActiveRecord(updated); setKeepDocument(Boolean(updated.keepDocument)); }
      toast.success(updated.keepDocument ? 'Document kept until you delete it' : 'Automatic deletion set for seven days from now');
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Unable to change retention.'); }
    finally { setRetentionBusy(false); }
  };

  const deleteStoredDocument = async (record: StoredAnalysisRecord) => {
    if (!window.confirm('Delete this uploaded document and its marking result now?')) return;
    setRetentionBusy(true);
    try {
      if (!await deleteAnalysisRecord(record.id, user?.id || 'guest')) throw new Error('Document unavailable.');
      setRecentRecords(current => current.filter(item => item.id !== record.id));
      if (activeRecord?.id === record.id) { setActiveRecord(null); setFile(null); setResult(null); setAnalysisStatus('idle'); }
      toast.success('Document and result deleted');
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Unable to delete document.'); }
    finally { setRetentionBusy(false); }
  };

  const exportStoredAnalysisRecord = (record: StoredAnalysisRecord) => {
    try { downloadMarkedAnalysisPdf(
      record.result,
      record.documentType,
      record.component,
      record.fileName,
      user?.name || user?.email,
      (record.engineVersion ?? 0) < ANALYSIS_ENGINE_VERSION,
      { reviewId: record.id, savedAt: record.createdAt, projectRevision: record.projectSource?.updatedAt }
    ); } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'The PDF could not be prepared. Your saved review is unchanged.'); }
  };

  const improveStoredAnalysisRecord = (record: StoredAnalysisRecord) => {
    const isStructural = record.result.rubricScore?.assessmentMode === "structural";
    const section = record.result.rubricScore?.sections.find((item) =>
      item.criteria.some((criterion) => criterion.status !== "met" && reviewPassage(criterion, isStructural))
    );
    const criterion = section?.criteria.find((item) => item.status !== "met" && reviewPassage(item, isStructural));

    if (!section || !criterion) {
      toast.info("No quoted passage is available to improve. Add the missing text to your document or paste a relevant section into Improve my writing.");
      return;
    }

    sendCriterionToImprovement(section.title, criterion, record);
  };

  useEffect(() => {
    let cancelled = false;
    listAnalysisRecords(userId)
      .then(records => {
        if (!cancelled) setRecentRecords(current =>
          [...current, ...records.filter(record => !current.some(item => item.id === record.id))].slice(0, 6));
      })
      .catch((error) => console.error("Failed to load stored document checks:", error));
    return () => { cancelled = true; };
  }, [userId]);

  useEffect(() => {
    if (routeAnalysisRecordId) void restoreStoredAnalysisRecord(routeAnalysisRecordId);
  }, [routeAnalysisRecordId, restoreStoredAnalysisRecord]);

  useEffect(() => {
    if (routeAnalysisRecordId) return;
    if (routeProjectReviewId) return;

    // A normal visit must not paste the last passage shared between other tools.
    const incoming = isReviewToolHandoff(location.state) && location.state.ownerId === userId ? location.state : null;
    if (!incoming?.selectedText?.trim()) return;
    saveToolHandoff(incoming, userId);
    setInputMode('paste');
    setHandoff(incoming);
    setFile(null);
    setManualText(incoming.selectedText);
    setManualFileName(textFileNameFrom(incoming.fileName));
    if (incoming.documentType === "proposal" || incoming.documentType === "report") {
      setDocumentType(incoming.documentType);
    }
    const part = inferSectionFromHandoff(incoming);
    setComponent(incoming.documentType === 'proposal' && !proposalSections.some(option => option.value === part) ? 'full' : part);
    setResult(null);
    setActiveRecord(null);
    setResultReused(false);
    setAnalysisStatus("idle");
    setAnalysisProgress(0);
    setAnalysisStage("Preparing document");
  }, [location.state, routeAnalysisRecordId, routeProjectReviewId, userId]);

  useEffect(() => {
    if (!routeProjectReviewId || projectsLoading || !user?.id) return;
    const requestKey = `${user.id}:${routeProjectReviewId}`;
    if (processedProjectReview.current === requestKey) return;
    const project = projects.find(item => item.id === routeProjectReviewId && item.userId === user.id);
    processedProjectReview.current = requestKey;
    if (!project) {
      setInputMode('paste');
      setFile(null); setHandoff(null); setManualText(''); setResult(null); setActiveRecord(null); setProjectSource(undefined);
      setProjectReviewNotice('This saved project could not be found for your account. Open My research work and try again.');
      return;
    }
    setInputMode('paste');
    setFile(null); setHandoff(null); setManualText(projectReviewText(project));
    setProjectSource({ ownerId: user.id, projectId: project.id, updatedAt: project.updatedAt });
    setManualFileName(textFileNameFrom(project.title)); setDocumentType(project.type); setComponent('full');
    setResult(null); setActiveRecord(null); setResultReused(false); setAnalysisStatus('idle');
    setProjectReviewNotice('Saved project text only. Edits here leave your manuscript unchanged. Check images and formatting in the export.');
  }, [projects, projectsLoading, routeProjectReviewId, user?.id]);

  const returnToSourceTool = () => {
    if (!handoff) return;
    navigate(getToolHandoffRoute(handoff.sourceTool), { state: handoff });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const candidate = input.files?.[0];
    if (!candidate || busy) return;
    const request = ++uploadSequence.current;
    setIsReadingFile(true);
    setUploadError("");
    try {
      const extracted = await extractDocumentText(candidate);
      if (request !== uploadSequence.current) return;
      setFile(candidate);
      setFileText(extracted.text);
      setResult(null);
      setActiveRecord(null);
      setResultReused(false);
      setAnalysisStatus("idle");
      setAnalysisError("");
      setAnalysisProgress(0);
      setAnalysisStage("Preparing document");
      toast.success(`Opened ${candidate.name}`, { description: `${extracted.wordCount.toLocaleString()} readable words.` });
    } catch (error) {
      if (request !== uploadSequence.current) return;
      const message = error instanceof Error ? error.message : 'The document could not be opened.';
      setUploadError(message);
      toast.error('Document not opened', { description: 'Your current document, text and result have been kept.' });
    } finally {
      input.value = '';
      if (request === uploadSequence.current) setIsReadingFile(false);
    }
  };

  const handleManualTextChange = (value: string) => {
    if (busy) return;
    resetCheck();
    setManualText(value);
    if (projectSource || handoff) setManualFileName(textFileNameFrom());
    setProjectSource(undefined);
    setProjectReviewNotice('');
    setHandoff(null);
  };

  const buildManualTextFile = () =>
    new File([manualText.trim()], manualFileName || "pasted-marking-guide-text.txt", {
      type: "text/plain",
      lastModified: Date.now(),
    });

  const handleAnalyze = async () => {
    if (busy) return;
    const request = ++uploadSequence.current;
    setAnalysisError("");
    setUploadError("");
    const sourceFile = isPaste ? (hasManualText ? buildManualTextFile() : null) : file;
    if (!sourceFile) return;
    const userId = user?.id || "guest";
    setAnalysisStatus("analyzing");
    setResult(null);
    setActiveRecord(null);
    setResultReused(false);
    setAnalysisProgress(8);
    setAnalysisStage("Reading the selected file and document details");

    try {
      if (activeProjectSource) {
        const saved = await readSavedProject(activeProjectSource.projectId);
        if (request !== uploadSequence.current) return;
        if (!saved || saved.userId !== userId || saved.updatedAt !== activeProjectSource.updatedAt || projectReviewText(saved).trim() !== manualText.trim()) throw new Error('The saved manuscript changed. Reopen its review to check the latest text.');
      }
      setAnalysisProgress(18);
      setAnalysisStage("Creating a secure fingerprint for duplicate checks");
      const fingerprint = await createDocumentFingerprint(sourceFile);
      if (request !== uploadSequence.current) return;
      setAnalysisProgress(36);
      setAnalysisStage("Checking for this exact saved structure review");
      const reusable = await findReusableAnalysis({
        userId,
        documentType,
        component,
        fileName: sourceFile.name,
        fingerprint,
        assessmentMode: 'structural', projectSource: activeProjectSource,
      });
      if (request !== uploadSequence.current) return;

      if (reusable.record?.result.rubricScore?.rubricVersion === STRUCTURAL_ENGINE_VERSION) {
        setAnalysisProgress(76);
        setAnalysisStage("Opening the original saved result");
        const record = reusable.record;

        setResult(record.result);
        setActiveRecord(record);
        setResultReused(true);
        setRecentRecords(current => [record, ...current.filter(item => item.id !== record.id)].slice(0, 6));
        setAnalysisProgress(100);
        setAnalysisStage("Marking-guide result ready");
        setAnalysisStatus("complete");
        toast.success("Saved checklist reopened");
        return;
      }

      setAnalysisProgress(54);
      setAnalysisStage("Identifying section headings and readable text cues");
      const analysis = await analyzeDocument(sourceFile, documentType, component, {
        mode: 'structural', externalProcessingConfirmed: false,
        identities: [user?.name || '', user?.email || ''],
        onProgress: (done, total, section) => {
          if (request !== uploadSequence.current) return;
          setAnalysisProgress(54 + Math.round(done / total * 30));
          setAnalysisStage(`Examining ${section}: ${done}/${total} criteria`);
        },
      });
      if (request !== uploadSequence.current) return;
      setAnalysisProgress(88);
      setAnalysisStage("Saving the local checklist and document copy");
      const record = await saveAnalysisRecord({
        userId,
        documentType,
        component,
        file: sourceFile,
        fileName: sourceFile.name,
        keepDocument,
        fingerprint,
        result: analysis,
        projectSource: activeProjectSource,
        cacheNotes: reusable.notes,
      });
      if (request !== uploadSequence.current) return;

      setResult(analysis);
      setActiveRecord(record);
      setRecentRecords(current => [record, ...current.filter(item => item.id !== record.id)].slice(0, 6));
      setAnalysisProgress(100);
      setAnalysisStage("Marking-guide result ready");
      setAnalysisStatus("complete");
      toast.success('Your chapter checklist is ready.');
    } catch (error) {
      if (request !== uploadSequence.current) return;
      console.error("Document analysis failed:", error);
      setAnalysisStatus("error");
      setAnalysisProgress(0);
      const message = error instanceof Error ? error.message : "The document could not be checked";
      setAnalysisError(message);
      toast.error(message);
    }
  };

  return (
    <DashboardLayout>
      <WorkspacePage dockPadding={result ? "standard" : "none"}>
        {reviewProject && documentType === reviewProject.type && manualText === projectReviewText(reviewProject) && (
          <ProjectWorkspaceNav project={reviewProject} active="review" showTitle className="mb-4" busy={busy} />
        )}
        <header className="mb-4 flex flex-wrap items-start justify-between gap-x-6 border-b sm:pb-3">
          <div>
            <h1 className="text-2xl font-semibold leading-8 sm:text-3xl">Check document structure</h1>
            <p className="mt-1 text-sm leading-5 text-muted-foreground">Find gaps in your proposal or report. This check gives no grade.</p>
          </div>
          <details className="w-full max-w-xl text-sm sm:mt-1">
            <summary className="min-h-11 cursor-pointer py-3 font-semibold text-primary">How the check works</summary>
            <div className="space-y-2 pb-3 leading-5 text-muted-foreground">
              <p>Keep chapter headings in a full document. For a short passage, select its section below. Check scans, tables and formatting in the original.</p>
              <p>The adapted {documentType} guide totals {currentGuideTotal} marks, including {methodologyMarks} for methodology. {documentType === 'report'
                ? 'Discussion, conclusions, recommendations and practice implications carry 19 marks.'
                : 'Include a work plan and budget. Results and discussion belong in the report.'}</p>
              <p>{markingGuideAdaptation}</p>
              <div className="flex flex-wrap gap-x-5 font-medium text-primary">
                <Link to="/marking-guide" className="inline-flex min-h-11 items-center underline underline-offset-4">Marking guide</Link>
                <Link to="/guidelines" className="inline-flex min-h-11 items-center underline underline-offset-4">UHPAB guidelines</Link>
              </div>
            </div>
          </details>
        </header>

        {projectsLoadError && routeProjectReviewId && <Alert className="mb-4"><AlertTitle>Saved project unavailable</AlertTitle><AlertDescription>{projectsLoadError}</AlertDescription></Alert>}
        <section className="grid min-w-0 grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
          <Card className="study-card min-w-0 space-y-3 rounded-lg p-3 [overflow-wrap:anywhere] sm:space-y-4 sm:p-5">
            <h2 className="sr-only">1. Add the document</h2>
            <Tabs value={inputMode} onValueChange={mode => {
              if (busy) return;
              resetCheck();
              setInputMode(mode === 'paste' ? 'paste' : 'upload');
            }}>
              <TabsList aria-label="Document source" className="grid w-full grid-cols-2">
                <TabsTrigger value="upload" disabled={busy} className="min-h-11"><Upload size={16} aria-hidden />Upload file</TabsTrigger>
                <TabsTrigger value="paste" disabled={busy} className="min-h-11"><ClipboardPaste size={16} aria-hidden />Paste text</TabsTrigger>
              </TabsList>
              <TabsContent value="upload" className="mt-3">
                <DocumentUploadField
                  id="file-upload"
                  label="Research document"
                  prompt="Choose a document"
                  description="PDF, Word (.docx) or TXT"
                  accept=".pdf,.docx,.txt"
                  fileName={file?.name}
                  errorId={uploadError ? 'marking-file-error' : undefined}
                  disabled={busy}
                  onChange={handleFileChange}
                  className="[&>label:first-child]:sr-only [&>label:last-child]:min-h-20 [&>label:last-child]:gap-2 [&>label:last-child]:p-3"
                />
                {file && fileText && !hasManualText && <Button type="button" size="sm" variant="link" disabled={busy} onClick={() => {
                  resetCheck();
                  setManualText(fileText);
                  setManualFileName(textFileNameFrom(file.name));
                  setProjectReviewNotice('');
                  setProjectSource(undefined);
                  setHandoff(null);
                  setInputMode('paste');
                }}>Edit extracted text</Button>}
              </TabsContent>
              <TabsContent value="paste" className="mt-3 space-y-2">
                {projectReviewNotice && <p className="border-l-2 border-primary pl-3 text-sm leading-5 text-muted-foreground">{projectReviewNotice}</p>}
                {handoff && <div className="flex flex-wrap items-center justify-between gap-x-2 text-sm">
                  <span>From {handoffSourceLabel}</span>
                  {handoff.sourceTool !== 'document-analysis' && (
                    <Button type="button" variant="link" size="sm" disabled={busy} onClick={returnToSourceTool}>Return to {handoffSourceLabel}</Button>
                  )}
                </div>}
                <WorkspaceTextField
                  id="marking-text"
                  label={projectSource ? 'Saved project text' : 'Document text'}
                  value={manualText}
                  onChange={event => handleManualTextChange(event.target.value)}
                  placeholder="Paste a full draft with headings or one section…"
                  rows={3}
                  disabled={busy}
                  className="min-h-24 leading-6 sm:min-h-36"
                />
                {hasManualText && <p className="text-right text-xs text-muted-foreground">{manualText.trim().split(/\s+/).length.toLocaleString()} words</p>}
              </TabsContent>
            </Tabs>
            {isReadingFile && <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="size-4 animate-spin" />Opening document…</p>}
            {uploadError && <WorkspaceStatusNote id="marking-file-error" tone="danger" title="Document not opened" description={uploadError} />}

            <div className="space-y-1.5">
              <Label id="marking-type-label">Document type</Label>
              <RadioGroup
                aria-labelledby="marking-type-label"
                disabled={busy}
                value={documentType}
                onValueChange={value => {
                  resetCheck();
                  setDocumentType(value as 'proposal' | 'report');
                  setComponent('full');
                }}
                className="grid grid-cols-2 gap-2"
              >
                {(['proposal', 'report'] as const).map(type => (
                  <Label key={type} htmlFor={type} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-secondary has-[[data-state=checked]]:text-primary">
                    <RadioGroupItem value={type} id={type} />
                    {type === 'proposal' ? 'Proposal' : 'Report'}
                  </Label>
                ))}
              </RadioGroup>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="marking-part">Part to check</Label>
              <Select disabled={busy} value={component} onValueChange={value => { resetCheck(); setComponent(value); }}>
                <SelectTrigger id="marking-part"><SelectValue placeholder="Select a section" /></SelectTrigger>
                <SelectContent>
                  {sectionOptions.map(section => <SelectItem key={section.value} value={section.value}>{section.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <p className="text-sm leading-5 text-muted-foreground">
              Remove names and patient details. Checks save a copy in this browser without AI. {!documentDeletionEnabled && 'In-app deletion is disabled. '}
              <Link to="/privacy" className="font-medium text-primary underline underline-offset-2">Privacy</Link>
            </p>
            <Button
              size="lg"
              onClick={handleAnalyze}
              disabled={(isPaste ? !hasManualText : !file) || busy}
              className="w-full px-3"
            >
              {analysisStatus === 'analyzing'
                ? <><Loader2 size={16} className="animate-spin" />Checking structure…</>
                : <>Check document structure<ArrowRight size={16} /></>}
            </Button>
            {analysisError && <WorkspaceStatusNote tone="danger" title="Document not checked" description={analysisError} />}
            {analysisStatus === 'analyzing' && (
              <OperationProgress title="Checking against the marking guide" stage={analysisStage} value={analysisProgress} steps={analysisSteps} />
            )}
          </Card>

          <Card className="study-card min-w-0 rounded-lg p-3 [overflow-wrap:anywhere] sm:p-5">
            <h2 ref={resultsHeading} tabIndex={-1} className="mb-3 flex scroll-mt-24 items-center gap-2 text-lg font-semibold leading-6 focus:outline-none">
              <ListChecks size={19} className="shrink-0 text-primary" aria-hidden />Review results
            </h2>
            {activeRecord && <p className="mb-3 text-sm font-medium text-muted-foreground">{savedCheckTitle(activeRecord)}</p>}
            {!result && (
              <WorkspaceEmptyState
                tone="info"
                icon={<Info size={22} />}
                title="Your checklist will appear here"
                description="Start with up to three priority fixes, then review the checklist by chapter."
              />
            )}

            {result && (
              <div className="space-y-5">
                <div className="border-l-2 border-primary bg-muted/40 p-3 text-sm leading-5">
                  <h3 className="font-semibold">{structural ? 'Structure only · No academic grade' : incomplete ? 'Assessment incomplete · No final grade' : 'Practice assessment · Not an official UHPAB grade'}</h3>
                  <p className="mt-1">{structural
                    ? 'Text matches do not establish quality. A missing match does not prove work is absent. Check the original for scanned text, tables, sources and formatting.'
                    : 'Unreadable evidence is pending, not a deduction. Check layout, source authenticity and scanned content in the original.'}</p>
                  {(earlierEngineResult || resultReused) && <p className="mt-1 font-medium">{earlierEngineResult ? 'Earlier saved review' : 'Saved review'} opened unchanged.</p>}
                </div>
                {!structural && <div className="space-y-2">
                  {!incomplete && <p className="text-xl font-semibold text-primary">{scorePercent}%</p>}
                  <p className="text-sm text-muted-foreground">
                    {allocation ? `${allocation.awarded} awarded / ${allocation.total}; ${allocation.pending} pending; ${allocation.withheld} withheld` : 'Historical result; assessment details unavailable'}
                  </p>
                  {!incomplete && <Progress aria-label="Practice score" value={scorePercent} />}
                </div>}
                {result.rubricScore ? (
                  <DocumentChecklist key={activeRecord?.id} rubric={result.rubricScore} guide={currentGuide} improve={improveCriterion} />
                ) : (
                  <ul className="list-disc pl-5 text-sm">{result.issues.map((issue, i) => <li key={i}>{issue}</li>)}</ul>
                )}

                {markedEvidence.length > 0 && !structural && result.rubricScore?.assessmentMode !== 'strict' && (
                  <div className="rounded-lg border bg-card p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="font-semibold">Color-marked evidence preview</h3>
                        <p className="text-sm text-muted-foreground">Common research language stays neutral; weak or missing rubric evidence gets attention.</p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-2 bg-card"
                        onClick={exportMarkingGuideReport}
                      >
                        <Download size={15} />
                        Export PDF
                      </Button>
                    </div>
                    <div className="space-y-2">
                      {markedEvidence.map((passage) => (
                        <div
                          key={passage.id}
                          className={
                            passage.tone === "missing"
                              ? "rounded-md border border-rose-200 bg-rose-50 p-3"
                              : "rounded-md border border-amber-200 bg-amber-50 p-3"
                          }
                        >
                          <div className="flex flex-col items-start gap-2">
                            <div>
                              <p className="text-sm font-semibold">{passage.label}</p>
                              <p className="mt-1 text-sm leading-6 text-muted-foreground">{passage.text}</p>
                            </div>
                            <Badge variant="outline" className="shrink-0 bg-card">
                              {passage.location}
                            </Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <Button variant="outline" onClick={exportMarkingGuideReport}>
                  <Download size={16} />{structural ? 'Export structure PDF' : 'Export review PDF'}
                </Button>
              </div>
            )}
          </Card>
        </section>

        <section className="mt-8">
          <Card className="study-card rounded-lg p-3 sm:p-5">
            <WorkspaceSectionHeader
              title="Saved document checks"
              description="Open a saved result without running another check."
              actions={<Button variant="outline" size="sm" asChild><Link to="/projects?view=archive">All saved reviews<ArrowRight size={16} /></Link></Button>}
            />

            {recentRecords.length === 0 ? (
              <WorkspaceEmptyState
                icon={<ClipboardCheck size={20} />}
                title="No stored document checks yet"
                description="Run a document check and it will appear here. Re-uploading the exact same file returns the same stored result."
              />
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {recentRecords.map((record) => (
                  <SavedWorkCard
                    key={record.id}
                    title={savedCheckTitle(record)}
                    meta={record.fileName === 'pasted-marking-guide-text.txt' ? 'Pasted text' : `${record.documentType} · ${record.component} · ${new Date(record.createdAt).toLocaleString('en-GB', { timeZone: 'Africa/Kampala', dateStyle: 'medium', timeStyle: 'short' })}`}
                    status={
                      <Badge variant="outline" className="bg-success-muted text-success-foreground">
                        {record.result.rubricScore?.assessmentMode === 'structural' ? 'Structure only' : gradingExportAllowed(record.result.rubricScore) ? `${record.result.matchedGuidelines}/${record.result.totalGuidelines}` : 'Pending assessment'}
                      </Badge>
                    }
                    summary={
                      <div className="flex flex-wrap gap-2 text-xs">
                        <span className="rounded-md bg-muted px-2 py-1">{Math.max(1, Math.round(record.fileSize / 1024))} KB</span>
                        {record.pageCount != null && <span className="rounded-md bg-muted px-2 py-1">{record.pageCount} pages</span>}
                        {documentDeletionEnabled && <span>{record.keepDocument ? 'Kept until you delete it' : `Expires ${new Date(record.expiresAt || new Date(record.createdAt).getTime() + 7 * 86400000).toLocaleDateString()}`}</span>}
                      </div>
                    }
                    actions={
                      <>
                      {documentDeletionEnabled && <Button variant="outline" size="sm" disabled={retentionBusy} onClick={() => updateRetention(record)}>{record.keepDocument ? 'Use seven-day deletion' : 'Keep this document'}</Button>}
                      {documentDeletionEnabled && <Button variant="outline" size="sm" disabled={busy || retentionBusy} onClick={() => deleteStoredDocument(record)}>Delete now</Button>}
                      <Button
                        type="button"
                        variant="default"
                        size="sm"
                        disabled={busy || retentionBusy}
                        aria-label={`Resume ${savedCheckTitle(record)}`}
                        onClick={() => void restoreStoredAnalysisRecord(record.id)}
                      >
                        <RotateCcw size={14} />
                        Resume
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="gap-2 bg-card"
                        onClick={() => exportStoredAnalysisRecord(record)}
                      >
                        <Download size={14} />
                        {record.result.rubricScore?.assessmentMode === 'structural' ? 'Export structure PDF' : 'Export review PDF'}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        className="gap-2"
                        onClick={() => improveStoredAnalysisRecord(record)}
                      >
                        <ArrowRight size={14} />
                        Improve issue
                      </Button>
                      </>
                    }
                  />
                ))}
              </div>
            )}
          </Card>
        </section>

        {result && (
          <WorkspaceActionDock
            title={structural ? 'Structure checklist ready' : incomplete ? 'Assessment incomplete' : 'Marking-guide report ready'}
            description={structural ? 'Export your checklist or review a chapter.' : incomplete ? 'Export the review with pending items included.' : `${result.matchedGuidelines}/${result.totalGuidelines} marks awarded.`}
            primaryAction={{
              label: structural ? 'Export structure PDF' : "Export review PDF",
              icon: <Download size={16} />,
              onClick: exportMarkingGuideReport,
            }}
            secondaryActions={documentType === 'proposal' && component === 'full' ? [{
              label: preparingSlides ? 'Reading proposal...' : 'Create defence slides',
              icon: preparingSlides ? <Loader2 size={16} className="animate-spin" /> : <Presentation size={16} />,
                disabled: busy,
              onClick: async () => {
                  const request = uploadSequence.current;
                setPreparingSlides(true);
                try {
                    const text = !isPaste && file ? (await extractDocumentText(file)).text : manualText;
                    if (request !== uploadSequence.current) return;
                  if (!text.trim()) throw new Error('Open or upload the original proposal before creating slides.');
                    const sourceProject = activeProjectSource
                      ? projects.find(project => project.id === activeProjectSource.projectId && isMatchingProposalSource(project, user?.id, text))
                    : undefined;
                  if (sourceProject) {
                    navigate(`/defence-slides?project=${encodeURIComponent(sourceProject.id)}`);
                  } else {
                      navigate('/defence-slides', { state: { defenceSource: { text, name: activeRecord?.fileName || (isPaste ? manualFileName : file?.name) } } });
                  }
                } catch (e) { toast.error(e instanceof Error ? e.message : 'The proposal could not be opened.'); }
                finally { setPreparingSlides(false); }
              },
            }] : []}
          />
        )}
      </WorkspacePage>
    </DashboardLayout>
  );
};

const WholeProjectReviewDevelopment = import.meta.env.DEV ? React.lazy(() => import('@/components/projects/WholeProjectReviewDevelopment')) : null;
const DocumentAnalysis = () => {
  const location = useLocation();
  const { user } = useAuth();
  const params = new URLSearchParams(location.search);
  const pinnedLink = params.has('reviewInput');
  const enabled = import.meta.env.DEV && runtimeConfig.projectStudyJourney && !isSupabaseConfigured;
  if (enabled && (pinnedLink || params.has('project')) && WholeProjectReviewDevelopment) return <React.Suspense fallback={<p role="status">Opening saved-version review...</p>}><WholeProjectReviewDevelopment key={`${user?.id || 'none'}:${params.get('project') || 'invalid'}`}/></React.Suspense>;
  if (pinnedLink) return <DashboardLayout><WorkspacePage><WorkspaceEmptyState title="Saved-version review unavailable" description="This link belongs to the private local preview. Its archived input has not been replaced with another document." actions={<Button asChild><Link to="/projects">Back to my research work</Link></Button>}/></WorkspacePage></DashboardLayout>;
  return <DocumentAnalysisLegacy key={`${user?.id || 'none'}:${location.key}`}/>;
};
export default DocumentAnalysis;
