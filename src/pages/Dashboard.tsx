import { savedProgress as projectProgress } from '@/lib/studentPlan';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Archive, BookOpen, FileSearch, FileText, HelpCircle, Lightbulb, PenLine, Plus } from 'lucide-react';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { WorkspacePage } from '@/components/workspace/WorkspacePage';
import { useAuth } from '@/contexts/AuthContext';
import { useProjects } from '@/contexts/ProjectContext';
import { listAnalysisRecords, type StoredAnalysisRecord } from '@/lib/documentAnalysisStore';
import { availableCopies } from '@/lib/sectionRecovery';
import { savedWritingSection } from '@/lib/projectSectionNavigation';
import type { Project } from '@/types';
import { savedMarkingSummary } from '@/lib/markingPresentation';



const dateLabel = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Recently' : new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'short', timeZone: 'Africa/Kampala',
  }).format(date);
};

const Dashboard = () => {
  const { user } = useAuth();
  const { projects, isLoading } = useProjects();

  const [checksOpen,setChecksOpen] = useState(false);
  const copies = useMemo(() => {
    try { return user?.id ? availableCopies(sessionStorage,user.id) : []; }
    catch { return []; }
  }, [user?.id]);
  const [checks, setChecks] = useState<StoredAnalysisRecord[]>([]);
  const [checksLoading, setChecksLoading] = useState(true);
  const [checksError, setChecksError] = useState(false);
  const [historyAttempt, setHistoryAttempt] = useState(0);
  const sortedProjects = useMemo(() => [...projects].sort((a, b) =>
    new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()), [projects]);
  const activeProject = sortedProjects.find((project) => projectProgress(project) < 100) || sortedProjects[0];
  const hasTopic = Boolean(user?.researchTopic?.trim());
  const completed = activeProject && projectProgress(activeProject) === 100;

  useEffect(() => {
    let cancelled = false;
    setChecks([]);
    setChecksLoading(true);
    setChecksError(false);
    if (!checksOpen || !user?.id) {
      setChecksLoading(false);
      return;
    }
    listAnalysisRecords(user.id, 4)
      .then((records) => { if (!cancelled) setChecks(records); })
      .catch(() => { if (!cancelled) setChecksError(true); })
      .finally(() => { if (!cancelled) setChecksLoading(false); });
    return () => { cancelled = true; };
  }, [user?.id, historyAttempt, checksOpen]);

  const nextAction = activeProject
    ? { label: completed ? 'Open my project' : 'Continue writing', route: `/projects/${activeProject.id}${completed ? '' : '/edit'}` }
    : hasTopic
      ? { label: 'Start my proposal', route: '/projects/new?type=proposal' }
      : { label: 'Find my research topic', route: '/research-topic-generator' };

  const otherProjects = sortedProjects.filter(project => project.id !== activeProject?.id);
  const recoveryLinks = copies.flatMap(copy => {
    const project = sortedProjects.find(item => item.id === copy.project && item.userId === user?.id);
    const label = project && savedWritingSection(project.type,copy);
    if (!project || !label) return [];
    const query = new URLSearchParams({section:copy.section,component:copy.component});
    const to = '/projects/' + project.id + '/edit?' + query;
    return [<li key={to}><Link className="block py-3 underline break-words" to={to}>{project.title} / {label}</Link></li>];
  });
  const resumeLabel = activeProject && !completed
    ? savedWritingSection(activeProject.type, activeProject.chapters?._activeWritingStep)
    : null;

  return (
    <DashboardLayout>
      <WorkspacePage className="research-dashboard space-y-5 sm:space-y-6">
        <header className="research-arrive flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold sm:text-3xl">My research</h1>
          <Button variant="ghost" size="sm" asChild className="gap-2">
            <Link to="/getting-started"><HelpCircle size={16} />Start here</Link>
          </Button>
        </header>
        {recoveryLinks.length > 0 && <details className="rounded-lg border p-3 text-sm">
          <summary className="cursor-pointer py-2 font-semibold">Review unsaved sections in this tab ({recoveryLinks.length})</summary>
          <ul>{recoveryLinks}</ul>
        </details>}

        <section aria-labelledby={isLoading ? undefined : "next-step-heading"} className="research-next-step research-arrive research-arrive-later relative border-y px-4 py-6 sm:px-6 sm:py-7">
          {isLoading ? (
            <div role="status" className="min-h-40 animate-pulse motion-reduce:animate-none">
              <p className="text-sm text-muted-foreground">Loading your research...</p>
            </div>
          ) : (
            <div className={activeProject ? "min-w-0" : "grid gap-5 sm:grid-cols-[minmax(0,1fr)_150px] sm:items-center lg:grid-cols-[minmax(0,1fr)_190px]"}>
              <div className="min-w-0">
                <p className="mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase text-teal-800 dark:text-teal-200">
                  {activeProject ? <PenLine size={15} /> : <Lightbulb size={15} />}
                  {activeProject ? completed ? 'Your latest project' : 'In progress' : 'Your next step'}
                </p>
                <h2 id="next-step-heading" className="max-w-3xl break-words text-lg font-semibold leading-snug sm:text-xl">
                  {activeProject ? activeProject.title : hasTopic ? 'Your topic is ready. Start your proposal.' : 'A good research project starts with a topic.'}
                </h2>
                {activeProject ? (
                  <div className="mt-4 max-w-md">
                    <div className="mb-2 flex flex-wrap justify-between gap-3 text-xs text-muted-foreground">
                      <span className="capitalize">{activeProject.type} - Updated {dateLabel(activeProject.updatedAt)}</span>
                      <span>{projectProgress(activeProject)}% self-reviewed</span>
                    </div>
                    <Progress value={projectProgress(activeProject)} className="research-progress h-1.5" aria-label="Project progress" />
                  </div>
                ) : (
                  <p className="mt-3 max-w-lg break-words text-sm leading-6 text-muted-foreground">
                    {hasTopic ? user?.researchTopic : 'Choose a health issue, who you want to study and where the study will take place.'}
                  </p>
                )}
                {resumeLabel && <p className="mt-4 break-words text-sm">Resume at <strong>{resumeLabel}</strong></p>}
                {!activeProject && <ol aria-label="Research journey" className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm">
                  {['Topic','Proposal','Data collection','Report','Defence'].map((step,i)=>
                    <li key={step} aria-current={i===Number(hasTopic)?'step':undefined}
                      className="text-muted-foreground aria-[current=step]:font-semibold aria-[current=step]:text-primary">{i+1}. {step}</li>)}
                </ol>}
                <div className="mt-4 flex flex-col items-stretch gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <Button asChild className="research-primary min-h-11 gap-2 shadow-sm">
                  <Link to={nextAction.route} state={!activeProject && hasTopic ? { prefillTitle: user?.researchTopic } : undefined}>
                  {activeProject ? <PenLine size={17} /> : hasTopic ? <Plus size={17} /> : <Lightbulb size={17} />}
                  {nextAction.label}<ArrowRight size={16} /></Link>
                </Button>
                {activeProject && !completed && <Button asChild variant="ghost"><Link to={`/projects/${activeProject.id}`}>Project overview</Link></Button>}
                {activeProject && <Button asChild variant="outline" className="min-h-11">
                  <Link to={`/projects/${activeProject.id}?prepare=1`}>Prepare for submission</Link>
                </Button>}
                {!activeProject && !hasTopic && (
                  <Button variant="ghost" size="sm" asChild><Link to="/projects/new?type=proposal">I already have a topic</Link></Button>
                )}
                </div>
              </div>
              {!activeProject && <img src="/research-notebook.webp" alt="" width={1536} height={1024} className="hidden h-auto w-40 justify-self-end object-contain sm:block lg:w-52" decoding="async" />}
            </div>
          )}
        </section>

        <section aria-label="Research tasks" className="research-arrive research-arrive-last grid gap-3 sm:grid-cols-2">
          <Link to="/document-analysis" className="research-task group flex min-w-0 items-start gap-3 rounded-lg border bg-card p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary"><FileSearch size={21} /></span>
            <div className="min-w-0 flex-1"><h2 className="font-semibold">Check my document</h2><p className="mt-1 text-sm leading-6 text-muted-foreground">Upload a draft for practice marking and corrections.</p></div>
            <ArrowRight size={16} className="mt-1 shrink-0 text-muted-foreground group-hover:text-primary" />
          </Link>
          <Link to="/guidelines" className="research-task group flex min-w-0 items-start gap-3 rounded-lg border bg-card p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary"><BookOpen size={21} /></span>
            <div className="min-w-0 flex-1"><h2 className="font-semibold">UHPAB guidelines</h2><p className="mt-1 text-sm leading-6 text-muted-foreground">Check section order and formatting.</p></div>
            <ArrowRight size={16} className="mt-1 shrink-0 text-muted-foreground group-hover:text-primary" />
          </Link>
        </section>

        <div className="research-arrive research-arrive-last grid min-w-0 gap-8 lg:grid-cols-2 lg:gap-10">
        <section aria-labelledby="projects-heading" className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="projects-heading" className="flex items-center gap-2 text-base font-semibold"><span className="h-4 w-1 rounded-full bg-teal-600" aria-hidden="true" />{activeProject && otherProjects.length ? 'Other projects' : 'Projects'}</h2>
            <Button variant="ghost" size="sm" asChild className="gap-2"><Link to="/projects">All projects<ArrowRight size={15} /></Link></Button>
          </div>
          {isLoading ? <p role="status" className="py-4 text-sm text-muted-foreground">Loading projects...</p> : otherProjects.length ? (
            <ul className="divide-y border-y">
              {otherProjects.slice(0, 3).map((project) => (
                <li key={project.id}>
                  <Link to={`/projects/${project.id}`} className="flex min-h-20 items-center gap-3 rounded-sm py-4 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <FileText size={19} className="shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1"><h3 className="line-clamp-2 break-words text-sm font-medium">{project.title}</h3><p className="mt-1 text-xs capitalize text-muted-foreground">{project.type} - {projectProgress(project)}% self-reviewed - {dateLabel(project.updatedAt)}</p></div>
                    <ArrowRight size={16} className="shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
          {sortedProjects.length > 0 && <Button variant="outline" size="sm" asChild className="mt-4 gap-2"><Link to="/projects/new"><Plus size={15} />New project</Link></Button>}
        </section>

        <details onToggle={event=>setChecksOpen(event.currentTarget.open)} className="min-w-0">
          <summary className="min-h-11 cursor-pointer font-semibold">Saved document checks</summary>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <Button variant="ghost" size="sm" asChild className="gap-2"><Link to="/projects?view=archive"><Archive size={15} />All saved reviews</Link></Button>
          </div>
          {checksLoading ? <p role="status" className="py-4 text-sm text-muted-foreground">Loading saved checks...</p> : checksError ? (
            <div role="alert" className="flex flex-wrap items-center gap-3 border-y py-4 text-sm"><span>Saved checks could not be loaded.</span><Button variant="outline" size="sm" onClick={() => setHistoryAttempt((value) => value + 1)}>Retry</Button></div>
          ) : checks.length ? (
            <ul className="divide-y border-y">
              {checks.map((check) => (
                <li key={check.id}><Link to="/document-analysis" state={{ documentAnalysisRecordId: check.id }} className="flex min-h-20 items-center gap-3 rounded-sm py-4 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <FileSearch size={19} className="shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1"><h3 className="truncate text-sm font-medium">{check.fileName}</h3><p className="mt-1 text-xs text-muted-foreground">{savedMarkingSummary(check.result.rubricScore).primary} - {dateLabel(check.updatedAt)}</p></div>
                  <ArrowRight size={16} className="shrink-0 text-muted-foreground" />
                </Link></li>
              ))}
            </ul>
          ) : <p className="border-t pt-3 text-sm text-muted-foreground">Completed document checks will appear here.</p>}
        </details>
        </div>
      </WorkspacePage>
    </DashboardLayout>
  );
};

export default Dashboard;
