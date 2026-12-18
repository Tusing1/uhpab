import { savedProgress as projectProgress, savedSectionCounts } from '@/lib/studentPlan';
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
import { savedMarkingSummary } from '@/lib/markingPresentation';
import { savedCheckTitle } from '@/components/DocumentChecklist';

const dateLabel = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Recently' : new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'short', timeZone: 'Africa/Kampala',
  }).format(date);
};

function SavedChecks({ userId }: { userId: string }) {
  const [checks, setChecks] = useState<StoredAnalysisRecord[]>([]);
  const [checksLoading, setChecksLoading] = useState(true);
  const [checksError, setChecksError] = useState(false);
  const [historyAttempt, setHistoryAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    listAnalysisRecords(userId, 4)
      .then(records => { if (!cancelled) setChecks(records); })
      .catch(() => { if (!cancelled) setChecksError(true); })
      .finally(() => { if (!cancelled) setChecksLoading(false); });
    return () => { cancelled = true; };
  }, [userId, historyAttempt]);

  const retry = () => {
    setChecksLoading(true);
    setChecksError(false);
    setHistoryAttempt(value => value + 1);
  };

  return (
    checksLoading ? <p role="status" className="py-4 text-sm text-muted-foreground">Loading saved checks...</p> : checksError ? (
      <div role="alert" className="flex flex-wrap items-center gap-3 border-y py-4 text-sm"><span>Saved checks could not be loaded.</span><Button variant="outline" size="sm" onClick={retry}>Retry</Button></div>
    ) : checks.length ? (
      <ul className="divide-y border-y">
        {checks.map((check) => (
          <li key={check.id}><Link to="/document-analysis" state={{ documentAnalysisRecordId: check.id }} className="flex items-center gap-3 rounded-sm py-3 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <FileSearch size={19} className="shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1"><h3 className="break-words text-sm font-medium">{savedCheckTitle(check)}</h3><p className="mt-1 text-xs text-muted-foreground">{savedMarkingSummary(check.result.rubricScore).primary} · {dateLabel(check.updatedAt)}</p></div>
            <ArrowRight size={16} className="shrink-0 text-muted-foreground" />
          </Link></li>
        ))}
      </ul>
    ) : <p className="border-t pt-3 text-sm text-muted-foreground">Completed document checks will appear here.</p>
  );
}

const Dashboard = () => {
  const { user } = useAuth();
  const { projects, isLoading, loadError, reloadProjects } = useProjects();

  const userId = user?.id;
  const [checksOpen, setChecksOpen] = useState(false);
  const copies = useMemo(() => {
    try { return userId ? availableCopies(sessionStorage, userId) : []; }
    catch { return []; }
  }, [userId]);
  const sortedProjects = useMemo(() => [...projects].sort((a, b) =>
    new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()), [projects]);
  const activeProject = sortedProjects.find((project) => projectProgress(project) < 100) || sortedProjects[0];
  const hasTopic = Boolean(user?.researchTopic?.trim());
  const completed = activeProject && projectProgress(activeProject) === 100;
  const counts = activeProject && savedSectionCounts(activeProject);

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
      <WorkspacePage className="research-dashboard space-y-4 text-foreground">
        <header className="flex flex-wrap items-center justify-between gap-x-2">
          <h1 className="text-xl font-semibold leading-8 sm:text-2xl">Research dashboard</h1>
          <Button variant="ghost" size="sm" asChild className="gap-1.5 px-1 text-primary sm:px-3">
            <Link to="/getting-started"><HelpCircle size={16} />Start here</Link>
          </Button>
        </header>
        {recoveryLinks.length > 0 && <details className="rounded-lg border p-3 text-sm">
          <summary className="cursor-pointer py-2 font-semibold">Review unsaved sections in this tab ({recoveryLinks.length})</summary>
          <ul>{recoveryLinks}</ul>
        </details>}

        <section aria-labelledby={isLoading ? undefined : "next-step-heading"} className="rounded-xl border border-primary/15 bg-secondary/60 p-4 sm:p-5">
          {isLoading ? (
            <div role="status" className="min-h-40 animate-pulse motion-reduce:animate-none">
              <p className="text-sm text-muted-foreground">Loading your research...</p>
            </div>
          ) : loadError ? (
            <div role="alert" className="space-y-3">
              <h2 id="next-step-heading" className="font-semibold">Projects could not be loaded</h2>
              <p className="break-words text-sm text-muted-foreground">{loadError}</p>
              <Button variant="outline" onClick={reloadProjects}>Try loading again</Button>
            </div>
          ) : (
            <div className={activeProject ? "grid items-center gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:gap-6" : "grid gap-5 sm:grid-cols-[minmax(0,1fr)_150px] sm:items-center lg:grid-cols-[minmax(0,1fr)_190px]"}>
              <div className="min-w-0">
                <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                  <p className="flex items-center gap-2 text-sm font-semibold text-primary">
                    {activeProject ? <PenLine size={15} /> : <Lightbulb size={15} className="text-warning" />}
                    {activeProject
                      ? <span><span className="capitalize">{activeProject.type}</span> {completed ? 'self-reviewed' : 'in progress'}</span>
                      : 'Your next step'}
                  </p>
                  {activeProject && <time className="text-xs text-muted-foreground" dateTime={activeProject.updatedAt}>Updated {dateLabel(activeProject.updatedAt)}</time>}
                </div>
                <h2 id="next-step-heading" className="max-w-3xl break-words text-lg font-semibold leading-snug sm:text-xl">
                  {activeProject ? activeProject.title : hasTopic ? 'Your topic is ready. Start your proposal.' : 'A good research project starts with a topic.'}
                </h2>
                {activeProject ? (
                  <div className="mt-4 max-w-lg space-y-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm tabular-nums">
                      {counts ? <>
                        <strong className="font-semibold">{counts.filled} of {counts.total} sections filled</strong>
                        <span className="text-muted-foreground">{counts.reviewed} of {counts.total} self-reviewed</span>
                      </> : <span>{projectProgress(activeProject)}% self-reviewed</span>}
                    </div>
                    <Progress value={counts ? 100 * counts.filled / counts.total : projectProgress(activeProject)}
                      className="h-1.5 bg-primary/10 shadow-none"
                      aria-label={counts ? 'Filled sections' : 'Self-reviewed sections'}
                      aria-valuetext={counts ? `${counts.filled} of ${counts.total} sections filled` : undefined} />
                  </div>
                ) : (
                  <p className="mt-3 max-w-lg break-words text-sm leading-6 text-muted-foreground">
                    {hasTopic ? user?.researchTopic : 'Choose a health issue, who you want to study and where the study will take place.'}
                  </p>
                )}
                {resumeLabel && <p className="mt-3 break-words text-sm">Resume at <strong>{resumeLabel}</strong></p>}
                {!activeProject && <ol aria-label="Research journey" className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm">
                  {['Topic','Proposal','Data collection','Report','Defence'].map((step,i)=>
                    <li key={step} aria-current={i===Number(hasTopic)?'step':undefined}
                      className="text-muted-foreground aria-[current=step]:font-semibold aria-[current=step]:text-primary">{i+1}. {step}</li>)}
                </ol>}
              </div>
              <div className={activeProject ? "flex flex-col gap-1.5" : "flex flex-col gap-2 sm:col-start-1 sm:flex-row sm:flex-wrap sm:items-center"}>
                <Button asChild className="min-h-11 gap-2">
                  <Link to={nextAction.route} state={!activeProject && hasTopic ? { prefillTitle: user?.researchTopic } : undefined}>
                  {nextAction.label}<ArrowRight size={16} /></Link>
                </Button>
                {activeProject && !completed && <Button asChild variant="outline"><Link to={`/projects/${activeProject.id}`}>Project overview</Link></Button>}
                {activeProject && <Button asChild variant="ghost" className="min-h-11 text-primary">
                  <Link to={`/projects/${activeProject.id}?prepare=1`}>Prepare for submission</Link>
                </Button>}
                {!activeProject && !hasTopic && (
                  <Button variant="ghost" size="sm" asChild><Link to="/projects/new?type=proposal">I already have a topic</Link></Button>
                )}
              </div>
              {!activeProject && <img src="/research-notebook.webp" alt="" width={1536} height={1024} className="hidden h-auto w-40 justify-self-end object-contain sm:col-start-2 sm:row-start-1 sm:row-span-2 sm:block lg:w-48" decoding="async" />}
            </div>
          )}
        </section>

        <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1.65fr)_minmax(16rem,1fr)] lg:gap-8">
          <section aria-labelledby="projects-heading" className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-x-2 border-b pb-1">
              <h2 id="projects-heading" className="text-base font-semibold">Recent projects</h2>
              <Button variant="ghost" size="sm" asChild className="text-primary">
                <Link to="/projects">All projects<ArrowRight size={15} /></Link>
              </Button>
            </div>
            {isLoading ? <p role="status" className="py-4 text-sm text-muted-foreground">Loading projects...</p> : otherProjects.length ? (
              <ul className="divide-y">
                {otherProjects.slice(0, 3).map(project => {
                  const sections = savedSectionCounts(project);
                  return (
                    <li key={project.id}>
                      <Link to={`/projects/${project.id}`} className="group flex items-center gap-3 rounded-sm py-3 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <FileText size={18} className="h-9 w-9 shrink-0 rounded-md bg-secondary p-2 text-primary" />
                        <div className="min-w-0 flex-1">
                          <h3 className="line-clamp-2 break-words text-sm font-semibold leading-5 group-hover:text-primary">{project.title}</h3>
                          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                            <span className="capitalize">{project.type}</span>
                            <time dateTime={project.updatedAt}>Updated {dateLabel(project.updatedAt)}</time>
                            {sections ? <span>{sections.filled}/{sections.total} filled · {sections.reviewed}/{sections.total} self-reviewed</span>
                              : <span>{projectProgress(project)}% self-reviewed</span>}
                          </p>
                        </div>
                        <ArrowRight size={16} className="shrink-0 text-muted-foreground group-hover:text-primary" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : !loadError && (
              <p className="py-3 text-sm text-muted-foreground">{activeProject ? 'Your only project is shown above.' : 'No projects yet.'}</p>
            )}
            <Button variant="outline" size="sm" asChild className="mt-2"><Link to="/projects/new"><Plus size={15} />New project</Link></Button>
          </section>

          <section aria-labelledby="tools-heading" className="min-w-0">
            <h2 id="tools-heading" className="flex min-h-11 items-center border-b pb-1 text-base font-semibold">Research tools</h2>
            {[
              { to: '/document-analysis', icon: FileSearch, title: 'Check structure and missing sections', detail: 'Upload a draft for feedback on layout and headings. No grade is given.' },
              { to: '/guidelines', icon: BookOpen, title: 'UHPAB guidelines', detail: 'Section order and formatting.' },
            ].map(({ to, icon: Icon, title, detail }) => (
              <Link key={to} to={to} className="group flex items-center gap-3 border-b py-3 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Icon size={18} className="h-9 w-9 shrink-0 rounded-md bg-secondary p-2 text-primary" />
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold group-hover:text-primary">{title}</h3>
                  <p className="mt-1 text-xs leading-4 text-muted-foreground">{detail}</p>
                </div>
                <ArrowRight size={16} className="shrink-0 text-muted-foreground group-hover:text-primary" />
              </Link>
            ))}
            <details onToggle={event=>setChecksOpen(event.currentTarget.open)} className="min-w-0">
              <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold marker:text-primary">Saved document checks</summary>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <Button variant="ghost" size="sm" asChild className="gap-2"><Link to="/projects?view=archive"><Archive size={15} />All saved reviews</Link></Button>
              </div>
              {checksOpen && userId && <SavedChecks key={userId} userId={userId} />}
            </details>
          </section>
        </div>
      </WorkspacePage>
    </DashboardLayout>
  );
};

export default Dashboard;
