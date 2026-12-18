import React, { useEffect, useMemo, useState } from "react";
import { documentDeletionEnabled, documentDeletionNotice } from '@/lib/researchRetention';
import { useNavigate } from "react-router-dom";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { WorkspacePage, WorkspacePageHeader } from "@/components/workspace/WorkspacePage";
import {
  WorkspaceEmptyState,
  WorkspaceInputField,
  WorkspaceStatusNote,
} from "@/components/workspace/WorkspaceWorkflow";
import { WorkspaceRecords, WorkspacePagination } from '@/components/workspace/WorkspaceRecords';
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/contexts/AuthContext";
import { createImprovementDownload } from "@/lib/contentImprovementEngine";
import { downloadContentImprovementPdf } from "@/lib/contentImprovementReport";
import { createHumanReviewDownload } from "@/lib/humanReviewEngine";
import { downloadHumanReviewPdf } from "@/lib/humanReviewReport";
import {
  ANALYSIS_ENGINE_VERSION,
  deleteAnalysisRecord,
  listAnalysisRecords,
  type StoredAnalysisRecord,
} from "@/lib/documentAnalysisStore";
import { savedCheckTitle } from "@/components/DocumentChecklist";
import { sanitizeFileName, triggerBrowserDownload } from "@/lib/download";
import {
  downloadMarkedAnalysisPdf,
  downloadPlagiarismPdf,
} from "@/lib/researchTextMarkers";
import {
  deleteToolResultRecord,
  deleteToolResultsForSourceDocument,
  listToolResultRecords,
  type StoredToolResultRecord,
} from "@/lib/toolResultStore";
import {
  Archive,
  Download,
  FileDown,
  FileSearch,
  FileText,
  PenLine,
  Search,
  ShieldCheck,
  Loader2,
  RefreshCw,
  Trash2,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";
import { readPrivateResearchFile } from "@/lib/privateResearchStorage";
import { savedMarkingSummary } from '@/lib/markingPresentation';

type ArchiveFilter = "all" | "analysis" | "improvement" | "humanizer" | "originality";

type ArchiveItem =
  | { kind: "analysis"; record: StoredAnalysisRecord }
  | { kind: "improvement"; record: StoredToolResultRecord<"content-improvement"> }
  | { kind: "humanizer"; record: StoredToolResultRecord<"humanizer"> }
  | { kind: "originality"; record: StoredToolResultRecord<"plagiarism-checker"> };

type ReviewArchivePanelProps = {
  className?: string;
};

const formatArchiveDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Saved recently";

  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
};

const fileBaseName = (value: string) => value.replace(/\.[^.]+$/, "") || "document";

const createTextDownload = (text: string, fileName: string) => {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  triggerBrowserDownload(url, sanitizeFileName(fileName));
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
};

export const ReviewArchivePanel = ({ className }: ReviewArchivePanelProps) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const userId = user?.id || "guest";
  const reviewerName = user?.name || user?.email;
  const [analysisRecords, setAnalysisRecords] = useState<StoredAnalysisRecord[]>([]);
  const [improvementRecords, setImprovementRecords] = useState<
    StoredToolResultRecord<"content-improvement">[]
  >([]);
  const [humanReviewRecords, setHumanReviewRecords] = useState<
    StoredToolResultRecord<"humanizer">[]
  >([]);
  const [originalityRecords, setOriginalityRecords] = useState<
    StoredToolResultRecord<"plagiarism-checker">[]
  >([]);
  const [filter, setFilter] = useState<ArchiveFilter>("all");
  const [query, setQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const [deletingRecordId, setDeletingRecordId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const loadArchive = async () => {
      setIsLoading(true);
      setLoadError('');
      setLoadedFor(null);
      setAnalysisRecords([]);
      setImprovementRecords([]);
      setHumanReviewRecords([]);
      setOriginalityRecords([]);
      try {
        const [analyses, improvements, humanReviews, originalityChecks] = await Promise.all([
          listAnalysisRecords(userId, 250),
          listToolResultRecords(userId, "content-improvement", 250),
          listToolResultRecords(userId, "humanizer", 250),
          listToolResultRecords(userId, "plagiarism-checker", 250),
        ]);

        if (cancelled) return;
        setAnalysisRecords(analyses);
        setImprovementRecords(improvements);
        setHumanReviewRecords(humanReviews);
        setOriginalityRecords(originalityChecks);
      } catch (error) {
        if (cancelled) return;
        console.error("Failed to load the review archive:", error);
        setLoadError('Saved reviews could not be loaded. Your saved work has not been changed.');
        toast.error("Saved review work could not be loaded");
      } finally {
        if (!cancelled) { setIsLoading(false); setLoadedFor(userId); }
      }
    };

    loadArchive();
    return () => {
      cancelled = true;
    };
  }, [userId, reload]);

  const archiveItems = useMemo<ArchiveItem[]>(() => {
    if (loadedFor !== userId) return [];
    const items: ArchiveItem[] = [
      ...analysisRecords.map((record) => ({ kind: "analysis" as const, record })),
      ...improvementRecords.map((record) => ({ kind: "improvement" as const, record })),
      ...humanReviewRecords.map((record) => ({ kind: "humanizer" as const, record })),
      ...originalityRecords.map((record) => ({ kind: "originality" as const, record })),
    ];

    return items.sort((a, b) => b.record.updatedAt.localeCompare(a.record.updatedAt));
  }, [analysisRecords, improvementRecords, humanReviewRecords, originalityRecords, loadedFor, userId]);

  const visibleItems = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return archiveItems.filter((item) => {
      if (filter !== "all" && item.kind !== filter) return false;
      if (!normalizedQuery) return true;

      const record = item.record;
      const searchable = [
        record.fileName,
        item.kind === "analysis" ? savedCheckTitle(item.record) : "",
        "documentType" in record ? record.documentType : "",
        "component" in record ? record.component : "",
        "section" in record ? record.section : "",
        "issueLabel" in record ? record.issueLabel : "",
        item.kind,
        item.kind === 'humanizer' ? 'wording review' : item.kind === 'originality' ? 'source-use review' : item.kind === 'analysis' ? 'marking guide' : 'writing improvement',
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return searchable.includes(normalizedQuery);
    });
  }, [archiveItems, filter, query]);
  const loading = isLoading || loadedFor !== userId;
  const countsReady = !loading && !loadError;
  const currentPage = Math.min(page, Math.max(1, Math.ceil(visibleItems.length / pageSize)));
  const pageItems = visibleItems.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const openItem = (item: ArchiveItem) => {
    if (item.kind === "analysis") {
      navigate("/document-analysis", {
        state: { documentAnalysisRecordId: item.record.id },
      });
      return;
    }

    const route = item.kind === "improvement"
      ? "/content-improvement"
      : item.kind === "humanizer"
        ? "/humanizer"
        : "/plagiarism-checker";

    navigate(route, {
      state: { toolResultRecordId: item.record.id },
    });
  };

  const recheckAnalysis = async (record: StoredAnalysisRecord) => {
    if ((record.engineVersion ?? 0) >= ANALYSIS_ENGINE_VERSION) {
      toast.success("This report already uses the current marking engine");
      return;
    }

    navigate('/document-analysis', { state: { documentAnalysisRecordId: record.id } });
    toast.info('Confirm external processing, then start a new marking-guide check.');
  };

  const deleteArchiveItem = async (item: ArchiveItem) => {
    setDeletingRecordId(item.record.id);

    try {
      if (item.kind === "analysis") {
        const deleted = await deleteAnalysisRecord(item.record.id, userId);
        if (!deleted) throw new Error("This saved document could not be found.");

        const linkedResultIds = await deleteToolResultsForSourceDocument(userId, item.record.fileName);
        const linkedIds = new Set(linkedResultIds);
        setAnalysisRecords((current) => current.filter((record) => record.id !== item.record.id));
        setImprovementRecords((current) => current.filter((record) => !linkedIds.has(record.id)));
        setHumanReviewRecords((current) => current.filter((record) => !linkedIds.has(record.id)));
        setOriginalityRecords((current) => current.filter((record) => !linkedIds.has(record.id)));
        toast.success(
          linkedResultIds.length > 0
            ? `Document and ${linkedResultIds.length} linked ${linkedResultIds.length === 1 ? "result" : "results"} removed`
            : "Saved document removed"
        );
        return;
      }

      const deleted = await deleteToolResultRecord(item.record.id, userId);
      if (!deleted) throw new Error("This saved review could not be found.");

      if (item.kind === "improvement") {
        setImprovementRecords((current) => current.filter((record) => record.id !== item.record.id));
      } else if (item.kind === "humanizer") {
        setHumanReviewRecords((current) => current.filter((record) => record.id !== item.record.id));
      } else {
        setOriginalityRecords((current) => current.filter((record) => record.id !== item.record.id));
      }
      toast.success("Saved review removed");
    } catch (error) {
      console.error("Failed to remove saved review:", error);
      toast.error(error instanceof Error ? error.message : "The saved review could not be removed");
    } finally {
      setDeletingRecordId(null);
    }
  };

  const exportItem = (item: ArchiveItem) => {
    if (item.kind === "analysis") {
      downloadMarkedAnalysisPdf(
        item.record.result,
        item.record.documentType,
        item.record.component,
        item.record.fileName,
        reviewerName,
        (item.record.engineVersion ?? 0) < ANALYSIS_ENGINE_VERSION
      );
      return;
    }

    if (item.kind === "improvement") {
      downloadContentImprovementPdf(
        item.record.result,
        item.record.fileName || "saved-improvement",
        reviewerName
      );
      return;
    }

    if (item.kind === "humanizer") {
      downloadHumanReviewPdf(
        item.record.result,
        item.record.fileName || "saved-human-review",
        reviewerName
      );
      return;
    }

    downloadPlagiarismPdf(
      item.record.result,
      item.record.fileName || "saved-originality-check",
      reviewerName
    );
  };

  const downloadSource = async (item: ArchiveItem) => {
    if (item.kind === "analysis") {
      try {
      const blob = await readPrivateResearchFile(item.record);
      const url = URL.createObjectURL(blob);
      triggerBrowserDownload(url, sanitizeFileName(item.record.fileName));
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      } catch (error) { toast.error(error instanceof Error ? error.message : 'Unable to retrieve private document.'); }
      return;
    }

    if (item.kind === "improvement") {
      createTextDownload(
        createImprovementDownload(item.record.result),
        `improved-${fileBaseName(item.record.fileName || "saved-improvement")}.txt`
      );
      return;
    }

    if (item.kind === "humanizer") {
      createTextDownload(
        createHumanReviewDownload(item.record.result),
        `human-review-${fileBaseName(item.record.fileName || "saved-human-review")}.txt`
      );
      return;
    }

    createTextDownload(
      item.record.inputText || item.record.inputPreview,
      `originality-input-${fileBaseName(item.record.fileName || "saved-check")}.txt`
    );
  };

  const renderItemDetails = (item: ArchiveItem) => {
    if (item.kind === "analysis") {
      const rubric = item.record.result.rubricScore;
      const needsFreshCheck = (item.record.engineVersion ?? 0) < ANALYSIS_ENGINE_VERSION;
      const summary = savedMarkingSummary(rubric);

      return {
        title: savedCheckTitle(item.record),
        label: rubric?.assessmentMode === 'structural' ? 'Structure check' : 'Marking guide',
        labelClass: "border-sky-200 bg-sky-50 text-sky-800",
        icon: <FileSearch className="h-5 w-5" />,
        primary: summary.primary,
        secondary: `${summary.secondary}${needsFreshCheck ? ' - earlier engine' : ''}`,
        context: `${item.record.documentType} - ${item.record.component} - ${item.record.analysisRuns} ${item.record.analysisRuns === 1 ? "run" : "runs"}${needsFreshCheck ? " - earlier engine" : ""}`,
        sourceLabel: "Original file",
        needsFreshCheck,
      };
    }

    if (item.kind === "improvement") {
      return {
        title: item.record.issueLabel || item.record.fileName || "Saved improvement",
        label: "Writing improvement",
        labelClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
        icon: <PenLine className="h-5 w-5" />,
        primary: `${item.record.result.changes.length} changes`,
        secondary: `${item.record.result.issues.length} issues reviewed`,
        context: item.record.section || item.record.fileName || "Academic writing correction",
        sourceLabel: "Improved TXT",
        needsFreshCheck: false,
      };
    }

    if (item.kind === "humanizer") {
      return {
        title: item.record.issueLabel || item.record.fileName || "Saved wording review",
        label: "Wording review",
        labelClass: "border-slate-200 bg-slate-50 text-slate-800",
        icon: <Wand2 className="h-5 w-5" />,
        primary: `${item.record.result.changes.length} wording ${item.record.result.changes.length === 1 ? 'change' : 'changes'}`,
        secondary: `${item.record.result.signals.length} patterns reviewed; not proof of authorship`,
        context: item.record.section || item.record.fileName || "Automated wording and style review",
        sourceLabel: "Review TXT",
        needsFreshCheck: false,
      };
    }

    return {
      title: item.record.fileName || item.record.issueLabel || "Saved source-use check",
      label: "Source-use review",
      labelClass: "border-amber-200 bg-amber-50 text-amber-800",
      icon: <ShieldCheck className="h-5 w-5" />,
      primary: `${item.record.result.uncommonFlagCount} wording flags`,
      secondary: `${item.record.result.uncommonFlagCount} ${item.record.result.uncommonFlagCount === 1 ? "passage needs" : "passages need"} review`,
      context: 'Local wording sample only; no source database comparison',
      sourceLabel: "Input TXT",
      needsFreshCheck: false,
    };
  };

  const renderActions = (item: ArchiveItem) => {
    const details = renderItemDetails(item);
    return <div role="group" aria-label={`Actions for ${details.title}`} className="flex min-w-0 flex-wrap gap-2">
      <Button variant="default" className="h-auto min-h-11 gap-2 whitespace-normal" disabled={deletingRecordId !== null} onClick={() => openItem(item)} aria-label={`Open ${details.title}`}><FileSearch size={16}/>{details.needsFreshCheck ? 'Open earlier result' : 'Open'}</Button>
      {!details.needsFreshCheck && <Button variant="outline" className="h-auto min-h-11 gap-2 whitespace-normal" disabled={deletingRecordId !== null} onClick={() => exportItem(item)} aria-label={`Export PDF for ${details.title}`}><Download size={16}/>Export PDF</Button>}
      <Button variant="outline" className="h-auto min-h-11 gap-2 whitespace-normal" disabled={deletingRecordId !== null} onClick={() => downloadSource(item)} aria-label={`Download ${details.sourceLabel} for ${details.title}`}><FileDown size={16}/>{details.sourceLabel}</Button>
      {item.kind === 'analysis' && details.needsFreshCheck && <Button variant="outline" className="h-auto min-h-11 gap-2 whitespace-normal" disabled={deletingRecordId !== null} onClick={() => recheckAnalysis(item.record)} aria-label={`Prepare recheck for ${details.title}`}><RefreshCw size={16}/>Prepare recheck</Button>}
      <AlertDialog>
        <AlertDialogTrigger asChild><Button variant="outline" size="icon" className="h-11 w-11 shrink-0 text-destructive" disabled={!documentDeletionEnabled || deletingRecordId !== null} aria-label={`Remove ${details.title} from saved reviews`} title={documentDeletionEnabled ? 'Remove saved review' : documentDeletionNotice}>{deletingRecordId === item.record.id ? <Loader2 size={16} className="animate-spin"/> : <Trash2 size={16}/>}</Button></AlertDialogTrigger>
        <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Remove this saved review?</AlertDialogTitle><AlertDialogDescription>
          {item.kind === 'analysis' ? `This permanently removes ${details.title}, its stored original file, marking result, and any writing or originality results sent directly from it.` : `This permanently removes the saved ${details.label.toLowerCase()} result for ${details.title}.`}
        </AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Keep review</AlertDialogCancel><AlertDialogAction disabled={!documentDeletionEnabled} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => deleteArchiveItem(item)}>Remove permanently</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
      </AlertDialog>
    </div>;
  };

  const count = (value: number) => countsReady ? value : loading ? 'Loading' : 'Unavailable';
  return (
    <div className={className}>
        <dl aria-label="Loaded review totals" className="grid min-w-0 grid-cols-2 gap-x-6 gap-y-4 border-y py-4 sm:grid-cols-3 lg:grid-cols-5">
          {[
            ['Loaded reviews', archiveItems.length], ['Marking guide', analysisRecords.length],
            ['Writing', improvementRecords.length], ['Wording', humanReviewRecords.length],
            ['Source use', originalityRecords.length],
          ].map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-sm text-muted-foreground">{label}</dt><dd className="mt-1 break-words text-lg font-semibold">{count(Number(value))}</dd></div>)}
        </dl>
        <p className="mt-2 text-xs text-muted-foreground">Up to 250 recent saved results per tool.</p>

        <section className="py-6">
          <Tabs value={filter} onValueChange={(value) => { setFilter(value as ArchiveFilter); setPage(1); }}>
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <TabsList aria-label="Review type" className="flex h-auto max-w-full flex-wrap justify-start gap-1 self-start">
                <TabsTrigger value="all" className="min-h-11">All</TabsTrigger>
                <TabsTrigger value="analysis" className="min-h-11">Marking guide</TabsTrigger>
                <TabsTrigger value="improvement" className="min-h-11">Writing</TabsTrigger>
                <TabsTrigger value="humanizer" className="min-h-11">Wording</TabsTrigger>
                <TabsTrigger value="originality" className="min-h-11">Source use</TabsTrigger>
              </TabsList>
            <div className="w-full xl:max-w-sm">
              <WorkspaceInputField id="review-search" label="Search saved reviews"
                value={query}
                onChange={(event) => { setQuery(event.target.value); setPage(1); }}
                placeholder="Search file, section, or issue"
              />
            </div>
          </div>

          <TabsContent value={filter} className="mt-5 min-w-0">
            {loading ? (
              <WorkspaceEmptyState
                icon={<Loader2 className="h-5 w-5 animate-spin" />}
                title="Loading saved review work"
                description="Loading marking checks, writing corrections, wording reviews and source-use checks."
              />
            ) : loadError ? (
              <WorkspaceStatusNote tone="danger" title="Saved reviews unavailable" description={loadError} actions={<Button variant="outline" className="gap-2" onClick={() => setReload(value => value + 1)}><RefreshCw size={16}/>Try again</Button>}/>
            ) : visibleItems.length === 0 ? (
              <WorkspaceEmptyState
                icon={<Archive size={22} />}
                title="No saved review matches this view"
                description="Change the filter, clear the search, or run a new document check."
                actions={
                  <>
                    <Button
                      variant="outline"
                      className="gap-2"
                      onClick={() => {
                        setQuery("");
                        setFilter("all");
                        setPage(1);
                      }}
                    >
                      <Search className="h-4 w-4" />
                      Clear filters
                    </Button>
                    <Button className="gap-2" onClick={() => navigate("/document-analysis")}>
                      <FileSearch className="h-4 w-4" />
                      Check document
                    </Button>
                  </>
                }
              />
            ) : (
              <>
                <WorkspaceRecords id="review-records" label="Saved reviews" records={pageItems} recordKey={item => `${item.kind}-${item.record.id}`} columns={[
                  { key: 'document', label: 'Document and review', className: 'md:w-[38%]', render: item => { const details = renderItemDetails(item); return <div className="space-y-2"><p className="font-semibold leading-6">{details.title}</p><Badge variant="outline" className={details.labelClass}>{details.label}</Badge>{details.context !== details.title && <p className="text-sm leading-6 text-muted-foreground">{details.context}</p>}<time dateTime={item.record.updatedAt} className="block text-xs text-muted-foreground">{formatArchiveDate(item.record.updatedAt)}</time></div>; } },
                  { key: 'result', label: 'Result', className: 'md:w-[24%]', render: item => { const details = renderItemDetails(item); return <div><p className="font-semibold">{details.primary}</p><p className="mt-1 text-sm leading-6 text-muted-foreground">{details.secondary}</p></div>; } },
                  { key: 'actions', label: 'Actions', render: renderActions },
                ]}/>
                <WorkspacePagination page={currentPage} total={visibleItems.length} pageSize={pageSize} onPageChange={setPage} resultsId="review-records" noun="reviews" singularNoun="review"/>
              </>
            )}
          </TabsContent>
          </Tabs>
        </section>
    </div>
  );
};

const ReviewArchive = () => {
  const navigate = useNavigate();

  return (
    <DashboardLayout>
      <WorkspacePage width="wide">
        <WorkspacePageHeader
          eyebrow="Saved review work"
          tone="info"
          icon={<Archive size={14} />}
          title="Review archive"
          description="Reopen saved marking checks, writing corrections, automated wording reviews and local source-use checks."
          actions={
            <Button className="gap-2" onClick={() => navigate("/document-analysis")}>
              <FileText className="h-4 w-4" />
              Check another document
            </Button>
          }
        />

        <ReviewArchivePanel className="mt-6" />
      </WorkspacePage>
    </DashboardLayout>
  );
};

export default ReviewArchive;
