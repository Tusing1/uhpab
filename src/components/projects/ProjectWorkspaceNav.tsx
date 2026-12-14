import { Link, useLocation } from 'react-router-dom';
import { FileSearch, LayoutDashboard, Library, PenLine, Presentation } from 'lucide-react';
import { cn } from '@/lib/utils';
import { projectWorkspaceLinks, projectReviewInputId, type ProjectWorkspaceArea } from '@/lib/projectWorkspaceNavigation';

const icons = { overview: LayoutDashboard, write: PenLine, sources: Library, review: FileSearch, defence: Presentation };

export function ProjectWorkspaceNav({ project, active, busy = false, unsaved = false, onEditorArea, showTitle = false, className, reviewInputId }: {
  project: { id: string; type: 'proposal' | 'report'; title: string };
  active: ProjectWorkspaceArea;
  busy?: boolean;
  unsaved?: boolean;
  onEditorArea?: (area: 'write' | 'sources') => void;
  showTitle?: boolean;
  className?: string;
  reviewInputId?: string;
}) {
  const location = useLocation();
  const items = projectWorkspaceLinks(project, reviewInputId || projectReviewInputId(location.search));
  if (!items.length) return null;
  return <div className={cn("min-w-0 border-y py-1.5", className)}>
    {showTitle && <p className="mb-2 break-words text-sm font-medium">Project: {project.title}</p>}
    <nav aria-label="Project workspace" className="grid min-w-0 grid-cols-5 gap-0.5 sm:flex sm:flex-wrap sm:gap-1">
      {items.map(item => {
        const Icon = icons[item.area];
        const editorAction = onEditorArea && (item.area === 'write' || item.area === 'sources');
        const disabled = busy || (unsaved && !editorAction);
        const className = cn('inline-flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-md px-0 py-1 text-[11px] sm:min-h-11 sm:flex-row sm:gap-2 sm:px-3 sm:py-2 sm:text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', item.area === active ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground', disabled && 'cursor-not-allowed opacity-50');
        const content = <><Icon size={16} className="shrink-0" aria-hidden="true"/><span className="max-w-full [overflow-wrap:anywhere]">{item.label}</span></>;
        return editorAction || disabled
          ? <button key={item.area} type="button" className={className} disabled={disabled} aria-current={item.area === active ? 'page' : undefined} title={disabled && unsaved ? 'Save changes before leaving this editor' : item.label} onClick={() => { if (item.area === 'write' || item.area === 'sources') onEditorArea?.(item.area); }}>{content}</button>
          : <Link key={item.area} to={item.to} className={className} aria-current={item.area === active ? 'page' : undefined}>{content}</Link>;
      })}
    </nav>
    {unsaved && <p className="mt-2 text-sm text-muted-foreground">Save your changes before opening Overview, Review or Defence.</p>}
  </div>;
}
