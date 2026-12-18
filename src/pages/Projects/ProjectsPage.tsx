import { savedProgress as getAverageProgress, savedSectionCounts } from '@/lib/studentPlan';

import React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { WorkspacePage } from '@/components/workspace/WorkspacePage';
import {
  WorkspaceEmptyState,
  WorkspaceInputField,
} from '@/components/workspace/WorkspaceWorkflow';
import { WorkspaceRecords, WorkspacePagination } from '@/components/workspace/WorkspaceRecords';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { 
  Archive,
  ArrowRight,
  FileSearch,
  FileText,
  Plus,
  Search,
  FileEdit,
  FilePlus,
  Loader2,
} from 'lucide-react';
import { useProjects } from '@/contexts/ProjectContext';
import { Progress } from '@/components/ui/progress';
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ReviewArchivePanel } from '@/pages/ReviewArchive';

const dateLabel = (value: string) => new Date(value).toLocaleDateString('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Kampala',
});

type ResearchWorkView = 'projects' | 'archive';

const ProjectsPage = () => {
  const { projects, isLoading, loadError, reloadProjects } = useProjects();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchTerm, setSearchTerm] = React.useState('');
  const [sortBy, setSortBy] = React.useState('updated');
  const [filterType, setFilterType] = React.useState('all');
  const [page, setPage] = React.useState(1);
  const pageSize = 20;
  const activeView: ResearchWorkView = searchParams.get('view') === 'archive' ? 'archive' : 'projects';

  const setActiveView = (view: ResearchWorkView) => {
    const nextParams = new URLSearchParams(searchParams);
    if (view === 'archive') {
      nextParams.set('view', 'archive');
    } else {
      nextParams.delete('view');
    }
    setSearchParams(nextParams);
  };

  const proposalCount = projects.filter((project) => project.type === 'proposal').length;
  const reportCount = projects.filter((project) => project.type === 'report').length;
  const averageProgress = projects.length
    ? Math.round(projects.reduce((sum, project) => sum + getAverageProgress(project), 0) / projects.length)
    : 0;

  // Filter and sort projects
  const filteredProjects = projects
    .filter(project => {
      // Filter by search term
      const matchesSearch = 
        project.title.toLowerCase().includes(searchTerm.toLowerCase());
      
      // Filter by type
      const matchesType = 
        filterType === 'all' || 
        project.type === filterType;
      
      return matchesSearch && matchesType;
    })
    .sort((a, b) => {
      // Sort by selected option
      if (sortBy === 'updated') {
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      } else if (sortBy === 'created') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      } else if (sortBy === 'alphabetical') {
        return a.title.localeCompare(b.title);
      } else if (sortBy === 'progress') {
        return getAverageProgress(b) - getAverageProgress(a);
      }
      return 0;
    });
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filteredProjects.length / pageSize)));
  const visibleProjects = filteredProjects.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <DashboardLayout>
      <WorkspacePage width="wide" className="space-y-4 text-foreground">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold leading-8">My research work</h1>
            {activeView === 'projects' && !isLoading && !loadError && projects.length > 0 && (
              <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                <li><strong className="font-semibold text-foreground">{projects.length}</strong> {projects.length === 1 ? 'project' : 'projects'}</li>
                <li>{proposalCount} {proposalCount === 1 ? 'proposal' : 'proposals'}</li>
                <li>{reportCount} {reportCount === 1 ? 'report' : 'reports'}</li>
                <li><strong className="font-semibold text-primary">{averageProgress}%</strong> self-reviewed on average</li>
              </ul>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm"><Link to="/projects/new"><Plus size={16} />New project</Link></Button>
            <Button asChild size="sm" variant="outline"><Link to="/document-analysis"><FileSearch size={16} />Check document</Link></Button>
          </div>
        </header>

        <Tabs value={activeView} onValueChange={value => setActiveView(value as ResearchWorkView)}>
          <TabsList aria-label="Research work areas" className="grid h-auto w-full grid-cols-2 gap-1 sm:inline-flex sm:w-auto">
            <TabsTrigger value="projects" className="min-h-11 min-w-0 gap-2 whitespace-normal px-2 data-[state=active]:text-primary sm:min-h-10 sm:px-3"><FileText size={16}/>Research projects</TabsTrigger>
            <TabsTrigger value="archive" className="min-h-11 min-w-0 gap-2 whitespace-normal px-2 data-[state=active]:text-primary sm:min-h-10 sm:px-3"><Archive size={16}/>Saved reviews</TabsTrigger>
          </TabsList>
          <TabsContent value={activeView} className="mt-4 min-w-0">
        {activeView === 'archive' ? (
          <ReviewArchivePanel />
        ) : (
          <>
            <div className="grid min-w-0 gap-3 min-[420px]:grid-cols-2 sm:grid-cols-[minmax(0,1fr)_minmax(140px,180px)_minmax(140px,180px)]">
              <div className="min-[420px]:col-span-2 sm:col-span-1">
                <WorkspaceInputField id="project-search" label="Search projects"
                  placeholder="Search by title"
                  value={searchTerm}
                  onChange={(e) => { setSearchTerm(e.target.value); setPage(1); }}
                />
              </div>
              <div className="grid min-w-0 gap-2"><Label htmlFor="project-type-filter">Project type</Label>
              <Select
                value={filterType}
                onValueChange={value => { setFilterType(value); setPage(1); }}
              >
                <SelectTrigger id="project-type-filter" className="min-h-11 gap-1 bg-card px-2 sm:px-3">
                  <SelectValue placeholder="Filter by type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  <SelectItem value="proposal">Proposals</SelectItem>
                  <SelectItem value="report">Reports</SelectItem>
                </SelectContent>
              </Select>
              </div>
              <div className="grid min-w-0 gap-2"><Label htmlFor="project-sort">Sort projects</Label>
              <Select
                value={sortBy}
                onValueChange={value => { setSortBy(value); setPage(1); }}
              >
                <SelectTrigger id="project-sort" className="min-h-11 gap-1 bg-card px-2 sm:px-3">
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="updated">Last updated</SelectItem>
                  <SelectItem value="created">Recently created</SelectItem>
                  <SelectItem value="alphabetical">Alphabetical</SelectItem>
                  <SelectItem value="progress">Most reviewed</SelectItem>
                </SelectContent>
              </Select>
              </div>
            </div>

            {isLoading ? (
              <WorkspaceEmptyState
                icon={<Loader2 className="h-5 w-5 animate-spin" />}
                title="Loading projects"
                description="Your research workspaces are being prepared."
              />
            ) : loadError ? (
              <WorkspaceEmptyState tone="danger" icon={<FileText size={22} />} title="Projects could not be loaded" description={loadError}
                actions={<Button onClick={reloadProjects}>Try loading again</Button>} />
            ) : filteredProjects.length === 0 ? (
              <WorkspaceEmptyState
                icon={searchTerm || filterType !== 'all' ? <Search size={22} /> : <FileText size={22} />}
                title={searchTerm || filterType !== 'all' ? 'No matching projects found' : 'No projects yet'}
                description={
                  searchTerm || filterType !== 'all'
                    ? "Try adjusting your search or filters to find the project you need."
                    : "Create your first research project to get started with UHPAB guidelines."
                }
                actions={
                  searchTerm || filterType !== 'all' ? (
                    <Button
                      variant="outline"
                      className="gap-2"
                      onClick={() => {
                        setSearchTerm('');
                        setFilterType('all');
                        setPage(1);
                      }}
                    >
                      <Search size={16} />
                      Clear filters
                    </Button>
                  ) : (
                    <Button className="gap-2" onClick={() => navigate('/projects/new')}>
                      <Plus size={16} />
                      New project
                    </Button>
                  )
                }
              />
            ) : (
              <div className="mt-4 min-w-0">
                <WorkspaceRecords
                  id="project-records"
                  label="Research projects"
                  records={visibleProjects}
                  recordKey={project => project.id}
                  columns={[
                    {
                      key: 'title', label: 'Project',
                      className: 'md:align-middle',
                      render: project => (
                        <>
                          <Link to={`/projects/${project.id}`} className="font-semibold leading-5 underline-offset-4 hover:text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
                            {project.title}
                          </Link>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1 font-medium capitalize text-primary">
                              {project.type === 'proposal' ? <FilePlus size={14} /> : <FileEdit size={14} />}
                              {project.type}
                            </span>
                            <time dateTime={project.updatedAt}>Updated {dateLabel(project.updatedAt)}</time>
                          </div>
                        </>
                      ),
                    },
                    {
                      key: 'progress', label: 'Section progress',
                      className: 'md:w-48 md:align-middle lg:w-56',
                      render: project => {
                        const counts = savedSectionCounts(project);
                        const progress = counts ? 100 * counts.filled / counts.total : getAverageProgress(project);
                        return (
                          <div className="max-w-xs space-y-1.5 tabular-nums">
                            {counts ? (
                              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                                <span className="font-semibold">{counts.filled} of {counts.total} filled</span>
                                <span className="text-xs text-muted-foreground">{counts.reviewed} of {counts.total} self-reviewed</span>
                              </div>
                            ) : <span>{progress}% self-reviewed</span>}
                            <Progress value={progress}
                              aria-label={`${counts ? 'Filled' : 'Self-reviewed'} sections for ${project.title}`}
                              aria-valuetext={counts ? `${counts.filled} of ${counts.total} sections filled` : undefined}
                              className="h-1.5 bg-primary/10 shadow-none" />
                          </div>
                        );
                      },
                    },
                    {
                      key: 'action', label: 'Next step',
                      className: 'md:w-36 md:align-middle',
                      render: project => {
                        const complete = getAverageProgress(project) === 100;
                        const label = complete ? 'Open' : 'Continue';
                        return (
                          <Button asChild variant="outline" size="sm" className="text-primary">
                            <Link to={`/projects/${project.id}${complete ? '' : '/edit'}`} aria-label={`${label} ${project.title}`}>
                              {label}<ArrowRight size={15} />
                            </Link>
                          </Button>
                        );
                      },
                    },
                  ]}
                />
                <WorkspacePagination page={currentPage} total={filteredProjects.length} pageSize={pageSize} onPageChange={setPage} resultsId="project-records" noun="projects" singularNoun="project"/>
              </div>
            )}
          </>
        )}
          </TabsContent>
        </Tabs>
      </WorkspacePage>
    </DashboardLayout>
  );
};

export default ProjectsPage;
