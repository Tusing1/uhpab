export type ProjectWorkspaceArea = 'overview' | 'write' | 'sources' | 'review' | 'defence';
type ProjectIdentity = { id: string; type: 'proposal' | 'report' };
export type ProjectWorkspaceLink = { area: ProjectWorkspaceArea; label: string; to: string };

const isProjectId = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]+$/.test(value);

export function isProjectEditorPaneChange(current: string, destination: string): boolean {
  try {
    const from = new URL(current), to = new URL(destination, from);
    if (from.origin !== to.origin || from.username !== to.username || from.password !== to.password || from.pathname !== to.pathname || from.hash !== to.hash || !/^\/projects\/[A-Za-z0-9_-]+\/edit$/.test(from.pathname)) return false;
    for (const url of [from, to]) {
      const open = url.searchParams.getAll('open');
      if (open.length > 1 || open.some(value => value !== 'sources')) return false;
      url.searchParams.delete('open');
      url.searchParams.sort();
    }
    return from.search === to.search;
  } catch { return false; }
}

export function isSavedWritingToolLink(search: string) {
  const params = new URLSearchParams(search);
  return ['projectId', 'inputId', 'sectionId', 'componentId', 'purpose', 'reviewInput'].some(key => params.has(key));
}

export function projectReviewInputId(search: string): string | null {
  const values = new URLSearchParams(search).getAll('reviewInput');
  return values.length === 1 && /^[a-f0-9]{64}$/.test(values[0]) ? values[0] : null;
}

export function withProjectReviewInput(path: string, inputId: string | null): string {
  if (!inputId || !/^[a-f0-9]{64}$/.test(inputId)) return path;
  const url = new URL(path, 'https://workspace.invalid');
  url.searchParams.set('reviewInput', inputId);
  return `${url.pathname}${url.search}`;
}

export function projectWorkspaceLinks(project: ProjectIdentity, reviewInputId: string | null = null): ProjectWorkspaceLink[] {
  if (!isProjectId(project.id)) return [];
  const base = `/projects/${project.id}`;
  return [
    { area: 'overview', label: 'Overview', to: base },
    { area: 'write', label: 'Write', to: `${base}/edit` },
    { area: 'sources', label: 'Sources', to: `${base}/edit?open=sources` },
    { area: 'review', label: 'Review', to: `/document-analysis?project=${project.id}` },
    ...(project.type === 'proposal' ? [{ area: 'defence' as const, label: 'Defence', to: `/defence-slides?project=${project.id}` }] : []),
  ].map(item => ({ ...item, to: item.area === 'defence' ? item.to : withProjectReviewInput(item.to, reviewInputId) })) as ProjectWorkspaceLink[];
}

export function projectReviewRouteId(search: string, state: unknown): string | null {
  const fromState = state && typeof state === 'object' && 'projectReviewId' in state ? state.projectReviewId : null;
  const candidate = isProjectId(fromState) ? fromState : new URLSearchParams(search).get('project');
  return isProjectId(candidate) ? candidate : null;
}
