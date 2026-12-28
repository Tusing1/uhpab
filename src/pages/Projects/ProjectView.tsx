import './project-library.css';
import { linkedProposal } from '@/lib/submissionReview';
import { originId, proposalGaps } from '@/lib/reportDraft';
import { FilePlus2, MessagesSquare } from 'lucide-react';
import { isSupabaseConfigured } from '@/lib/runtimeConfig';
import { ResearchCompanion } from '@/components/projects/ResearchCompanion';
import { ResearchReview } from '@/components/projects/ResearchReview';
import { studentPlan, type PlanStep } from '@/lib/studentPlan';
import { NextTask } from '@/components/projects/StudentChecks';
import { revisionKey } from '@/lib/submissionWorkspace';
import React, { useEffect, useState } from 'react';
import { Link, useParams, useNavigate, useLocation } from 'react-router-dom';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { WorkspacePage, WorkspacePageHeader } from '@/components/workspace/WorkspacePage';
import { ProjectWorkspaceNav } from '@/components/projects/ProjectWorkspaceNav';
import {
  WorkspaceEmptyState,
  WorkspaceMetric,
  WorkspaceStatusNote,
} from '@/components/workspace/WorkspaceWorkflow';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

import { useProjects } from '@/contexts/ProjectContext';
import { useAuth } from '@/contexts/AuthContext';
import { ArrowRight, PenLine, MoreVertical, Trash2, Download, AlertCircle, CalendarDays, Clock, Library, FileText, Loader2 } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { toast } from "sonner";
import { generateReport } from '@/lib/api';
import { ManuscriptDownload, focusManuscriptDownloads } from '@/components/projects/ManuscriptDownload';
import { sanitizeFileName, triggerBrowserDownload } from '@/lib/download';
import { Progress } from '@/components/ui/progress';
import type { Project } from '@/types';
import { projectSectionLinks } from '@/lib/projectSectionNavigation';
import { projectReferenceCount } from '@/lib/projectReferences';
import { exportFailure } from '@/lib/writingFailure';
import { runtimeConfig } from '@/lib/runtimeConfig';
import { documentDeletionEnabled, documentDeletionNotice } from '@/lib/researchRetention';

const ProjectReviewHistoryDevelopment = import.meta.env.DEV ? React.lazy(() => import('@/components/projects/ProjectReviewHistoryDevelopment')) : null;
function FillReport({report, proposal}: {report: Project; proposal: Project}) {
  const {readSavedProject, updateProject} = useProjects();
  const [open,setOpen] = React.useState(false);
  const [busy,setBusy] = React.useState(false);
  const plan = React.useMemo(()=>proposalGaps(report,proposal),[report,proposal]);
  if (!plan) return null;
  const fill = async () => {
    setBusy(true);
    try {
      const saved = await readSavedProject(proposal.id);
      if (!saved || saved.updatedAt !== proposal.updatedAt) throw Error('The proposal changed. Reload before copying.');
      await updateProject(plan.project);
      setOpen(false);
      toast.success(plan.recheck ? 'Blank sections filled. Recheck your response file in Chapter Four.' : 'Blank sections filled. Check the methods against what you actually did.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Reload your report and try again.');
    } finally { setBusy(false); }
  };
  return <AlertDialog open={open} onOpenChange={value=>{if(!busy)setOpen(value);}}>
    <AlertDialogTrigger asChild><Button variant="outline"><FilePlus2 className="mr-2 h-4 w-4"/>Fill gaps from proposal</Button></AlertDialogTrigger>
    <AlertDialogContent className="max-h-[90dvh] overflow-y-auto">
      <AlertDialogHeader>
        <AlertDialogTitle>Copy into {plan.labels.length} blank report sections?</AlertDialogTitle>
        <AlertDialogDescription>Existing text, results and the proposal stay unchanged. New sources are added to your library. Review the methods and references before exporting.</AlertDialogDescription>
      </AlertDialogHeader>
      {plan.recheck && <p className="text-sm font-medium" role="alert">The questionnaire or objectives will change. You will need the original anonymous response file to recheck your results in Chapter Four. Cancel if you do not have it.</p>}
      <ul className="list-disc pl-5 text-sm">{plan.labels.map((label,i)=><li key={i}>{label}</li>)}</ul>
      <AlertDialogFooter>
        <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
        <Button disabled={busy} onClick={fill}>{busy?'Copying...':'Copy blank sections only'}</Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}

function ReportLink({source}: {source: Project}) {
  const {projects, startReport} = useProjects();
  const navigate = useNavigate();
  const [busy,setBusy] = React.useState(false);
  const [open,setOpen] = React.useState(false);
  const linked = projects.find(p=>p.userId===source.userId && p.schoolId===source.schoolId &&
    (source.type==='proposal' ? originId(p)===source.id : p.type==='proposal' && p.id===originId(source)));
  if (linked) return <>
    <Button asChild variant="outline"><Link to={'/projects/'+linked.id}>Open linked {linked.type}</Link></Button>
    {source.type==='report' && <FillReport key={source.updatedAt+linked.updatedAt} report={source} proposal={linked}/>}
  </>;
  if (source.type!=='proposal') return null;
  if(source.chapters._surveyPlan)return <Button asChild><Link to={'/projects/new?survey='+source.id}>
    <FilePlus2 className="mr-2 h-4 w-4"/>Analyse survey responses</Link></Button>;
  const create = async () => {
    setBusy(true);
    try {
      const report = await startReport(source);
      toast.success('Report draft created. Your proposal is unchanged.');
      navigate('/projects/'+report.id);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Reload your projects and try again.');
    } finally { setBusy(false); }
  };
  return <AlertDialog open={open} onOpenChange={value=>{if(!busy)setOpen(value);}}>
    <AlertDialogTrigger asChild><Button variant="outline"><FilePlus2 className="mr-2 h-4 w-4"/>Start report</Button></AlertDialogTrigger>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Create a separate report?</AlertDialogTitle>
        <AlertDialogDescription>
          Your proposal stays unchanged. The report copies saved Chapters 1–3, references, sources and shared appendix text once. Later edits stay separate.
          Update the methods to reflect what you actually did. Findings, discussion and review progress start fresh.
          {source.chapters?._publishedData===true
            ? ' Published records mode, definitions and abbreviations carry over. Add the verified data and source in Chapter Four.'
            : (!Array.isArray(source.chapters?._dataQuestions) || !source.chapters._dataQuestions.length) && ' No response columns are linked yet. To analyse a survey file, build the questionnaire in Chapter Three first or add it separately in the report.'}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
        <Button disabled={busy} onClick={create}>{busy?'Creating report...':'Create report'}</Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}

const ProjectStudyJourneyDevelopment = import.meta.env.DEV ? React.lazy(() => import('@/components/projects/ProjectStudyJourneyDevelopment')) : null;

const ProjectView = () => {
  const { projectId } = useParams<{ projectId: string }>();
  const [isDownloading, setIsDownloading] = useState(false);
  const [reviewCopy,setReviewCopy] = useState(true);
  const [lastDownload, setLastDownload] = useState<{ url: string; fileName: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [openDeleteAlert, setOpenDeleteAlert] = useState(false);
  const navigate = useNavigate();
  const [error, setError] = useState<string>('');
  
  const { projects, readSavedProject, deleteProject, isLoading, loadError, reloadProjects } = useProjects();
  
  const { user } = useAuth();
  const exportRequest = React.useRef(0);
  const downloadLock = React.useRef(false);
  useEffect(() => {
    const requests = exportRequest;
    downloadLock.current = false;
    setIsDownloading(false);
    setLastDownload(null);
    return () => { requests.current++; };
  }, [user?.id, projectId]);
  useEffect(() => () => { if (lastDownload) URL.revokeObjectURL(lastDownload.url); }, [lastDownload]);

  const projectData: Project | null = projectId && user?.id ? projects.find(p => p.id === projectId && p.userId === user.id) || null : null;

  const {search}=useLocation();
  useEffect(()=>{
    if(!projectData || isLoading || new URLSearchParams(search).get('prepare')!=='1') return;
    const panel = document.querySelector<HTMLDetailsElement>('[data-submission-review]');
    if (!panel) return;
    panel.open = true;
    panel.querySelector('summary')?.focus({preventScroll:true});
    panel.scrollIntoView({block:'start'});
  },[search,projectData?.id,isLoading]);

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      if (projectId) {
        await deleteProject(projectId);
        navigate('/projects');
        toast.success("Project deleted successfully");
      }
    } catch (err) {
      console.error("Failed to delete project:", err);
      setError("Failed to delete project. Please try again.");
      toast.error("Failed to delete project. Please try again.");
    } finally {
      setIsDeleting(false);
      setOpenDeleteAlert(false);
    }
  };

  const handleDownload = async (format: 'pdf' | 'docx' = 'docx', compactResults=false) => {
    if (downloadLock.current) return;
    if (!projectId || !user?.id || !projectData) {
      toast.error("Project ID or User ID is missing.");
      return;
    }

    downloadLock.current = true;
    const request = ++exportRequest.current;
    setIsDownloading(true);
    const downloadToastId = toast.loading(`Preparing ${format.toUpperCase()}`, {
      description: "Collecting the saved project sections.",
    });
    try {
      const saved = await readSavedProject(projectId);
      if (request !== exportRequest.current) return;
      if (!saved || saved.updatedAt !== projectData.updatedAt) throw new Error('This manuscript changed elsewhere. Reopen its saved version before exporting. Nothing has been replaced.');
      const report = await generateReport(projectId, user.id, projectData.type, format, {
        ...saved,
        student: user, reviewCopy, compactResults
      }, message => { if (request === exportRequest.current) toast.loading('Preparing whole manuscript PDF', { id: downloadToastId, description: message }); });
      if (request !== exportRequest.current) { if (report?.url) URL.revokeObjectURL(report.url); return; }
      
      if (report && report.url) {
        const title = sanitizeFileName(projectData.title || 'research');
        const stem = (title.length>92 ? title.slice(0,93).replace(/\s+\S*$/, '') : title).replace(/(?:\s+(?:at|in|a|the|of|and|for))+$/i,'').replace(/[, .-]+$/, '') || 'research';
        const fileName = stem + ' - ' + projectData.type + (reviewCopy ? ' review' : '') + '.' + report.format;
        triggerBrowserDownload(report.url, fileName, { notify: false });
        setLastDownload({ url: report.url, fileName });
        toast.success("Download started", {
          id: downloadToastId,
          description: `${fileName} is ready. Confirm the browser save prompt, or use the prepared download options above the workspace.`,
        });
      } else {
        toast.error("Failed to generate report or URL is missing.", { id: downloadToastId });
        setError("Failed to generate report or URL is missing.");
      }
    } catch (err) {
      if (request !== exportRequest.current) return;
      console.error("Download failed:", err);
      const message=exportFailure(err);
      setError(message);
      toast.error(message, { id: downloadToastId });
    } finally {
      if (request === exportRequest.current) { downloadLock.current = false; setIsDownloading(false); }
      else toast.dismiss(downloadToastId);
    }
  };

  const plan = React.useMemo(() => projectData ? studentPlan(projectData, projectData.type) : null, [projectData]);
  const openStep = ({ section, component }: PlanStep) =>
    navigate('/projects/' + projectId + '/edit?' + new URLSearchParams({ section, component }));

  // Format date to readable format
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-GB', {
      timeZone: 'Africa/Kampala',
      year: 'numeric', 
      month: 'short', 
      day: 'numeric' 
    });
  };

  const sourceCount = Array.isArray(projectData?.chapters?._sourcesLibrary) ? projectData.chapters._sourcesLibrary.length : 0;
  const referenceCount = projectReferenceCount(projectData?.chapters?.references);
  const tableFigureCount = Array.isArray(projectData?.chapters?._tableFigureRegister) ? projectData.chapters._tableFigureRegister.length : 0;

  if (isLoading) {
    return (
      <DashboardLayout>
        <WorkspacePage>
          <WorkspaceEmptyState
            icon={<Loader2 className="h-5 w-5 animate-spin" />}
            title="Loading project"
            description="Your saved research workspace is being prepared."
          />
        </WorkspacePage>
      </DashboardLayout>
    );
  }

  if (loadError) {
    return <DashboardLayout><WorkspacePage><WorkspaceEmptyState tone="danger" icon={<AlertCircle size={22} />}
      title="Project could not be loaded" description={loadError} actions={<Button onClick={reloadProjects}>Try loading again</Button>} /></WorkspacePage></DashboardLayout>;
  }

  if (!projectData && !isLoading) {
    return (
      <DashboardLayout>
        <WorkspacePage>
          <WorkspaceEmptyState
            tone="warning"
            icon={<FileText size={22} />}
            title="Project not found"
            description="The project you are looking for does not exist or has been deleted."
            actions={<Button onClick={() => navigate('/projects')}>Back to projects</Button>}
          />
        </WorkspacePage>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <WorkspacePage width="wide" dockPadding="none" className="project-overview space-y-5">
        {projectData && <ProjectWorkspaceNav project={projectData} active="overview" busy={isDeleting}/>}
        <WorkspacePageHeader
          eyebrow={projectData?.type === 'proposal' ? 'Research proposal' : 'Research report'}
          tone="info"
          icon={<FileText size={14} />}
          title={projectData?.title || 'Research project'}
          description={projectData.type === 'proposal' ? 'Chapters 1–3' : 'Chapters 1–5'}
          actions={
            <>
              <Button asChild><Link to={'/projects/'+projectId+'/edit'}><PenLine size={16} />{plan?.remaining.length ? 'Continue writing' : 'Open editor'}</Link></Button>
              <Button variant="outline" onClick={focusManuscriptDownloads}><Download size={16} />Export</Button>
              {documentDeletionEnabled && <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" aria-label="More project actions" title="More project actions">
                    <MoreVertical className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>Project actions</DropdownMenuLabel>
                  <AlertDialog open={openDeleteAlert} onOpenChange={setOpenDeleteAlert}>
                    <AlertDialogTrigger asChild>
                      <DropdownMenuItem disabled={!documentDeletionEnabled} title={documentDeletionNotice} onSelect={(event) => {
                        event.preventDefault();
                        setOpenDeleteAlert(true);
                      }}>
                        <Trash2 className="mr-2 h-4 w-4" />
                        <span>{documentDeletionEnabled ? 'Delete project' : 'Deletion disabled'}</span>
                      </DropdownMenuItem>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete this project?</AlertDialogTitle>
                        <AlertDialogDescription>
                          This permanently deletes this research project and its saved sections. This action cannot be undone.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction disabled={!documentDeletionEnabled || isDeleting} onClick={handleDelete}>
                          {isDeleting ? 'Deleting...' : 'Delete project'}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </DropdownMenuContent>
              </DropdownMenu>}
            </>
          }
          aside={plan && <NextTask plan={plan} open={openStep} disabled={isDeleting} />}
        />

        {plan && projectData && <section aria-label="Writing plan" className="project-plan">
          <ResearchCompanion chapters={projectData.chapters} plan={plan} report={projectData.type==='report'} disabled={isDeleting} open={openStep}/>

          <div className="project-plan-actions">
            <ReportLink key={'report-link-'+projectData.id} source={projectData}/>
            {isSupabaseConfigured && <Button asChild variant="outline"><Link to={'/manuscript-review/'+projectData.id}><MessagesSquare size={16}/>Supervisor review</Link></Button>}
            <ResearchReview key={projectId} proposal={linkedProposal(projectData,projects)} project={projectData} plan={plan} open={openStep} disabled={isDeleting}
              revision={revisionKey(projectData)} files={focusManuscriptDownloads}
              defence={()=>navigate('/defence-slides?'+new URLSearchParams({[projectData.type==='report'?'report':'project']:projectData.id}))}
              editTitle={()=>navigate('/projects/' + projectId + '/edit?focusTitle=1')} />
          </div>
        </section>}

        {error && (
          <WorkspaceStatusNote
            tone="danger"
            icon={<AlertCircle className="h-4 w-4" />}
            title="Project action failed"
            description={error}
          />
        )}

        {lastDownload && (
          <WorkspaceStatusNote
            tone="success"
            icon={<Download className="h-4 w-4" />}
            title="Download started"
            description={
              <span>
                If nothing appeared in your browser, use this link:{" "}
                <a href={lastDownload.url} download={lastDownload.fileName} className="font-medium underline">
                  {lastDownload.fileName}
                </a>
              </span>
            }
          />
        )}

        {import.meta.env.DEV && runtimeConfig.projectStudyJourney && ProjectStudyJourneyDevelopment && <React.Suspense fallback={<p role="status">Loading study journey...</p>}><ProjectStudyJourneyDevelopment key={`${user.id}:${projectData.id}`} project={projectData} ownerId={user.id}/></React.Suspense>}

        <section className="project-sections" aria-labelledby="research-content-heading">
          <h2 id="research-content-heading" className="text-lg font-semibold">Research content</h2>
          <p className="mt-1 text-sm text-muted-foreground">The bars show sections you have checked. Your saved drafts count separately from self-review.</p>
          <div className="chapter-list mt-3 grid min-w-0 gap-x-6 md:grid-cols-2">
            {projectSectionLinks(projectData).map(({ section, title, to }) => {
              const steps = plan?.steps.filter(s => s.section === section) || [];
              const reviewed = steps.filter(s => s.checked).length;
              const filled = steps.filter(s => s.text).length;
              const value = steps.length ? Math.round(reviewed * 100 / steps.length) : 0;
              const heading = title.toLowerCase().replace(/(^|: )([a-z])/g, (_, prefix, initial) => prefix + initial.toUpperCase());
              return (
                <Link key={section} to={to} aria-label={'Open ' + heading} className="chapter-list-item">
                  <div className="flex items-center justify-between gap-3">
                    <span className="min-w-0 break-words font-semibold">{heading}</span>
                    <ArrowRight size={17} className="shrink-0 text-primary" aria-hidden="true" />
                  </div>
                  <Progress value={value} className="mt-3 h-1.5 bg-primary/10 shadow-none" aria-label={title + ' self-reviewed sections'} />
                  <div className="mt-2 flex flex-wrap justify-between gap-x-2 text-sm tabular-nums text-muted-foreground">
                    <span>{filled} of {steps.length} filled</span>
                    <span>{reviewed} of {steps.length} reviewed</span>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {import.meta.env.DEV && runtimeConfig.projectReviewHistory && ProjectReviewHistoryDevelopment && projectData && user?.id === projectData.userId && <React.Suspense fallback={<p role="status">Loading saved-version history...</p>}>
          <ProjectReviewHistoryDevelopment key={`${user.id}:${projectData.id}`} project={projectData} ownerId={user.id}/>
        </React.Suspense>}

        <section className="grid gap-5 lg:grid-cols-[0.95fr_1.05fr]">
          <Card className="study-card rounded-lg">
            <CardHeader>
              <CardTitle>Project details</CardTitle>
              <CardDescription>{projectData.type === 'proposal' ? 'Research proposal' : 'Final report'}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border bg-card p-4">
                  <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                    <CalendarDays className="h-4 w-4" />
                    Created
                  </div>
                  <p className="mt-2 font-semibold">{projectData?.createdAt ? formatDate(projectData.createdAt) : 'Not available'}</p>
                </div>
                <div className="rounded-lg border bg-card p-4">
                  <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                    <Clock className="h-4 w-4" />
                    Last updated
                  </div>
                  <p className="mt-2 font-semibold">{projectData?.updatedAt ? formatDate(projectData.updatedAt) : 'Not available'}</p>
                </div>
              </div>

            </CardContent>
          </Card>

          <Card className="study-card rounded-lg">
            <CardHeader>
              <CardTitle>Evidence workspace</CardTitle>
              <CardDescription>Sources, references, and result data connected to this project.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="evidence-metrics grid gap-2 sm:grid-cols-3">
                <WorkspaceMetric label="Saved sources" value={sourceCount} detail="Evidence library" tone="info" />
                <WorkspaceMetric label="References" value={referenceCount} detail="Listed entries" tone="success" />
                <WorkspaceMetric label="Tables/figures" value={tableFigureCount} detail="Report items" tone="warning" />
              </div>
              <Button onClick={() => navigate(`/projects/${projectId}/edit?open=sources`)} className="w-full gap-2">
                <Library className="h-4 w-4" />
                Open evidence tools
              </Button>
            </CardContent>
          </Card>
        </section>

        <ManuscriptDownload title={projectData.title} plan={plan} chapters={projectData.chapters || {}} openStep={openStep} reviewCopy={reviewCopy} setReviewCopy={setReviewCopy} projectType={projectData.type} busy={isDownloading} onDownload={compact => handleDownload('docx',compact)} onDownloadPdf={compact => handleDownload('pdf',compact)} onReviewCorrections={() => navigate(`/projects/${projectId}/edit?review=manuscript`)} />
      </WorkspacePage>
    </DashboardLayout>
  );
};

export default ProjectView;
