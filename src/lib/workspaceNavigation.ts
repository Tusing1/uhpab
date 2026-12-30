export type WorkspaceRole = 'researcher' | 'school-student' | 'school-supervisor' | 'school-admin';
export type WorkspaceNavIcon = 'home' | 'projects' | 'topic' | 'chapters' | 'document' | 'writing' | 'wording' | 'sources' | 'slides' | 'guidelines' | 'marking' | 'help' | 'feedback' | 'school' | 'supervisor' | 'students';
export type WorkspaceNavItem = { to: string; label: string; icon: WorkspaceNavIcon };
export type WorkspaceNavGroup = { label: string; items: WorkspaceNavItem[] };
export type WorkspaceCrumb = { label: string; to?: string };

const homes: Record<WorkspaceRole, WorkspaceNavItem> = {
  researcher: { to: '/dashboard', label: 'Dashboard', icon: 'home' },
  'school-student': { to: '/student-workspace', label: 'Student workspace', icon: 'document' },
  'school-supervisor': { to: '/supervisor-dashboard', label: 'Supervisor workspace', icon: 'supervisor' },
  'school-admin': { to: '/school-dashboard', label: 'School workspace', icon: 'school' },
};

const projects: WorkspaceNavItem = { to: '/projects', label: 'My research work', icon: 'projects' };
const work: WorkspaceNavGroup = { label: 'Write', items: [
  { to: '/research-topic-generator', label: 'Find a topic', icon: 'topic' },
  { to: '/chapter-work', label: 'Work on a chapter', icon: 'chapters' },
  { to: '/defence-slides', label: 'Defence slides', icon: 'slides' },
] };
const review: WorkspaceNavGroup = { label: 'Review', items: [
  { to: '/document-analysis', label: 'Check my document', icon: 'document' },
  { to: '/content-improvement', label: 'Improve my writing', icon: 'writing' },
  { to: '/humanizer', label: 'Polish wording', icon: 'wording' },
  { to: '/plagiarism-checker', label: 'Check source use', icon: 'sources' },
] };
const guidance: WorkspaceNavGroup = { label: 'Guidance', items: [
  { to: '/guidelines', label: 'UHPAB guidelines', icon: 'guidelines' },
  { to: '/marking-guide', label: 'Marking guide', icon: 'marking' },
] };
const help: WorkspaceNavGroup = { label: 'Help', items: [
  { to: '/getting-started', label: 'Start here', icon: 'help' },
  { to: '/feedback', label: 'Feedback and support', icon: 'feedback' },
] };

// Presentation only. Existing route guards and server permissions remain authoritative.
export function workspaceNavigation(role: WorkspaceRole, online = false) {
  const access: WorkspaceNavItem = {to:'/school-access',label:'School access',icon:'school'};
  const inbox: WorkspaceNavItem = {to:'/manuscript-review',label:role==='school-admin'?'Review register':role==='school-supervisor'?'Assigned reviews':'Supervisor review',icon:'supervisor'};
  const home = online && role==='school-admin' ? access : online && role==='school-supervisor' ? inbox : homes[role];
  const staff = role === 'school-admin' || role === 'school-supervisor';
  const primary: WorkspaceNavGroup = {
    label: role === 'school-admin' ? 'School' : role === 'school-supervisor' ? 'Supervision' : 'Workspace',
    items: [home, ...(staff ? [] : [projects]), ...(role === 'school-supervisor' ? [{ to: '/supervisor-students', label: 'Assigned students', icon: 'students' as const }] : [])],
  };
  if (online) {
    primary.items = staff ? [home, home===access ? inbox : access] :
      [role==='school-student' ? inbox : home, projects, ...(role==='school-student' ? [] : [inbox]), access];
  }
  return { home, groups: [primary, ...(staff ? [] : [work, review]), guidance, help] };
}

const labels: Record<string, string> = {
  '/dashboard': 'Dashboard', '/student-workspace': 'Student workspace',
  '/school-dashboard': 'School workspace', '/supervisor-dashboard': 'Supervisor workspace',
  '/supervisor-students': 'Assigned students', '/projects': 'My research work',
  '/getting-started': 'Start here', '/review-history': 'Review archive',
  '/guidelines': 'UHPAB guidelines', '/marking-guide': 'Marking guide',
  '/document-analysis': 'Check my document', '/defence-slides': 'Defence slides',
  '/content-improvement': 'Improve my writing', '/humanizer': 'Polish wording',
  '/plagiarism-checker': 'Check source use', '/research-topic-generator': 'Find a topic',
  '/chapter-work': 'Work on a chapter', '/premium': 'Premium', '/settings': 'Settings',
  '/feedback': 'Feedback and support',
};

export function workspacePageLabel(pathname: string, search = '') {
  if (pathname.startsWith('/manuscript-review')) return 'Supervisor review';
  if (pathname === '/school-access') return 'School access';
  if (pathname === '/projects/new') return 'Create project';
  if (pathname === '/projects/practice') return 'Guided practice';
  if (/^\/projects\/[^/]+\/edit$/.test(pathname)) return new URLSearchParams(search).get('open') === 'sources' ? 'Project sources' : 'Write';
  if (/^\/projects\/[^/]+$/.test(pathname)) return 'Project overview';
  if (pathname.startsWith('/supervisor-students/')) return 'Student review';
  if (pathname.startsWith('/chapter-work/')) return 'Chapter workspace';
  if (pathname === '/projects' && new URLSearchParams(search).get('view') === 'archive') return 'Review archive';
  return labels[pathname] || 'UHPAB Study';
}

export function isWorkspaceNavActive(to: string, pathname: string) {
  if (to === '/projects') return pathname === '/review-history' || pathname === '/projects' || pathname.startsWith('/projects/');
  if (to === '/chapter-work') return pathname === to || pathname.startsWith(`${to}/`);
  if (to === '/supervisor-students') return pathname === to || pathname.startsWith(`${to}/`);
  return pathname === to;
}

export function workspaceBreadcrumbs(pathname: string, search: string, role: WorkspaceRole): WorkspaceCrumb[] {
  const home = homes[role], current = { label: workspacePageLabel(pathname, search) };
  if (pathname === home.to) return [current];
  const crumbs: WorkspaceCrumb[] = [{ label: home.label, to: home.to }];
  if (pathname === '/projects/new' || /^\/projects\/[A-Za-z0-9_-]+(?:\/edit)?$/.test(pathname)) crumbs.push({ label: projects.label, to: projects.to });
  const editing = pathname.match(/^\/projects\/([A-Za-z0-9_-]+)\/edit$/);
  if (editing) crumbs.push({ label: 'Project overview', to: `/projects/${editing[1]}` });
  if (pathname === '/review-history' || pathname === '/projects' && new URLSearchParams(search).get('view') === 'archive') crumbs.push({ label: projects.label, to: projects.to });
  if (pathname.startsWith('/supervisor-students/')) crumbs.push({ label: 'Assigned students', to: '/supervisor-students' });
  if (pathname.startsWith('/chapter-work/')) crumbs.push({ label: 'Work on a chapter', to: '/chapter-work' });
  return [...crumbs, current];
}

export function workspaceBackRoute(pathname: string, search: string, role: WorkspaceRole) {
  return workspaceBreadcrumbs(pathname, search, role).at(-2)?.to || null;
}
