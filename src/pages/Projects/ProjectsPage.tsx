
import React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { WorkspacePage, WorkspacePageHeader } from '@/components/workspace/WorkspacePage';
import {
  WorkspaceEmptyState,
  WorkspaceMetric,
  WorkspaceInputField,
} from '@/components/workspace/WorkspaceWorkflow';
import { WorkspaceRecords, WorkspacePagination } from '@/components/workspace/WorkspaceRecords';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { 
  Archive,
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
import { Badge } from '@/components/ui/badge';
import type { Project } from '@/types';
import { ReviewArchivePanel } from '@/pages/ReviewArchive';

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

  const getAverageProgress = (project: Project) => {
    const values = Object.values(project.progress || {}).filter((value): value is number => typeof value === 'number');
    if (values.length === 0) return 0;
    return values.reduce((a, b) => a + b, 0) / values.length;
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
      <WorkspacePage width="wide" className="space-y-6">
        <WorkspacePageHeader
          eyebrow="Research workspace"
          tone="info"
          icon={<FileText size={14} />}
          title="My research work"
          description="Continue projects and reopen saved document reviews from one place."
          actions={
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                onClick={() => navigate('/projects/new')}
                className="gap-2"
              >
                <Plus size={16} />
                <span>New project</span>
              </Button>
              <Button
                variant="outline"
                onClick={() => navigate('/document-analysis')}
                className="gap-2"
              >
                <FileText size={16} />
                <span>Check document</span>
              </Button>
            </div>
          }
          aside={
            activeView === 'projects' ? <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
              <WorkspaceMetric label="Projects" value={projects.length} detail="Total workspaces" tone="info" />
              <WorkspaceMetric label="Proposals / reports" value={`${proposalCount}/${reportCount}`} detail="Current split" tone="success" />
              <WorkspaceMetric className="col-span-2 sm:col-span-1" label="Average section progress" value={`${averageProgress}%`} detail="Across all projects" tone={averageProgress >= 70 ? 'success' : averageProgress >= 35 ? 'warning' : 'neutral'} />
            </div> : undefined
          }
        />

        <Tabs value={activeView} onValueChange={value => setActiveView(value as ResearchWorkView)}>
          <TabsList aria-label="Research work areas" className="h-auto max-w-full flex-wrap justify-start gap-1">
            <TabsTrigger value="projects" className="min-h-11 gap-2 whitespace-normal"><FileText size={16}/>Research projects</TabsTrigger>
            <TabsTrigger value="archive" className="min-h-11 gap-2 whitespace-normal"><Archive size={16}/>Saved reviews</TabsTrigger>
          </TabsList>
          <TabsContent value={activeView} className="mt-6 min-w-0">
        {activeView === 'archive' ? (
          <ReviewArchivePanel />
        ) : (
          <>
            <div className="grid min-w-0 gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(140px,180px)_minmax(140px,180px)]">
                <WorkspaceInputField id="project-search" label="Search projects"
                  placeholder="Search by title"
                  value={searchTerm}
                  onChange={(e) => { setSearchTerm(e.target.value); setPage(1); }}
                />
              <div className="grid gap-2"><Label htmlFor="project-type-filter">Project type</Label>
              <Select
                value={filterType}
                onValueChange={value => { setFilterType(value); setPage(1); }}
              >
                <SelectTrigger id="project-type-filter" className="min-h-11 border-foreground/35">
                  <SelectValue placeholder="Filter by type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  <SelectItem value="proposal">Proposals</SelectItem>
                  <SelectItem value="report">Reports</SelectItem>
                </SelectContent>
              </Select>
              </div>
              <div className="grid gap-2"><Label htmlFor="project-sort">Sort projects</Label>
              <Select
                value={sortBy}
                onValueChange={value => { setSortBy(value); setPage(1); }}
              >
                <SelectTrigger id="project-sort" className="min-h-11 border-foreground/35">
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="updated">Last updated</SelectItem>
                  <SelectItem value="created">Recently created</SelectItem>
                  <SelectItem value="alphabetical">Alphabetical</SelectItem>
                  <SelectItem value="progress">Highest progress</SelectItem>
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
              <div className="mt-5 min-w-0">
                <WorkspaceRecords id="project-records" label="Research projects" records={visibleProjects} recordKey={project => project.id} columns={[
                  { key: 'title', label: 'Project', className: 'md:w-[42%]', render: project => <Link to={`/projects/${project.id}`} className="font-semibold leading-6 text-primary underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">{project.title}</Link> },
                  { key: 'type', label: 'Type', render: project => <Badge variant="outline" className="gap-1">{project.type === 'proposal' ? <FilePlus size={14}/> : <FileEdit size={14}/>}{project.type === 'proposal' ? 'Proposal' : 'Report'}</Badge> },
                  { key: 'progress', label: 'Section progress', render: project => <div className="space-y-2"><span>{Math.round(getAverageProgress(project))}%</span><Progress value={getAverageProgress(project)} aria-label={`Section progress for ${project.title}`} className="h-1.5"/></div> },
                  { key: 'updated', label: 'Last updated', render: project => <time dateTime={project.updatedAt}>{new Date(project.updatedAt).toLocaleDateString()}</time> },
                ]}/>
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
