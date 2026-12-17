import * as React from "react";
import { MoreHorizontal, Upload } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type WorkflowTone = "neutral" | "info" | "success" | "warning" | "danger";
type WorkflowActionVariant = "default" | "outline" | "secondary" | "ghost" | "destructive";

const metricTones: Record<WorkflowTone, string> = {
  neutral: "border-border bg-muted/30 text-foreground",
  info: "border-info/20 bg-info-muted text-info-foreground",
  success: "border-success/20 bg-success-muted text-success-foreground",
  warning: "border-warning/20 bg-warning-muted text-warning-foreground",
  danger: "border-destructive/20 bg-destructive/5 text-destructive",
};

const panelTones: Record<WorkflowTone, string> = {
  neutral: "border-border bg-card text-card-foreground",
  info: "border-info/20 bg-info-muted text-info-foreground",
  success: "border-success/25 bg-success-muted text-success-foreground",
  warning: "border-warning/25 bg-warning-muted text-warning-foreground",
  danger: "border-destructive/20 bg-destructive/5 text-destructive",
};

const iconTones: Record<WorkflowTone, string> = {
  neutral: "border-border bg-card text-muted-foreground",
  info: "border-info/20 bg-card text-info",
  success: "border-success/25 bg-card text-success",
  warning: "border-warning/25 bg-card text-warning",
  danger: "border-destructive/20 bg-card text-destructive",
};

interface WorkspaceSectionHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
}

const WorkspaceSectionHeader = React.forwardRef<HTMLDivElement, WorkspaceSectionHeaderProps>(
  ({ className, title, description, icon, actions, ...props }, ref) => (
    <div
      ref={ref}
      className={cn("mb-4 flex gap-3", actions ? "flex-col" : "items-start justify-between", className)}
      {...props}
    >
      <div className="min-w-0 flex-1">
        <h2 className="break-words text-lg font-semibold leading-6">{title}</h2>
        {description && <p className="mt-0.5 text-sm leading-6 text-muted-foreground">{description}</p>}
      </div>
      {(icon || actions) && (
        <div className="flex max-w-full flex-wrap items-center gap-2">
          {icon && <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">{icon}</span>}
          {actions}
        </div>
      )}
    </div>
  )
);
WorkspaceSectionHeader.displayName = "WorkspaceSectionHeader";

interface DocumentUploadFieldProps {
  id: string;
  label: string;
  prompt: string;
  description: string;
  accept: string;
  fileName?: string | null;
  disabled?: boolean;
  errorId?: string;
  onChange: React.ChangeEventHandler<HTMLInputElement>;
  className?: string;
}

const DocumentUploadField = ({
  id,
  label,
  prompt,
  description,
  accept,
  fileName,
  disabled,
  errorId,
  onChange,
  className,
}: DocumentUploadFieldProps) => (
  <div className={cn("grid min-w-0 gap-2", className)}>
    <Label id={`${id}-label`} htmlFor={id}>{label}</Label>
    <input id={id} type="file" accept={accept} onChange={onChange} disabled={disabled} aria-labelledby={`${id}-label`} aria-describedby={[`${id}-help`, errorId].filter(Boolean).join(' ')} aria-invalid={errorId ? true : undefined} className="peer sr-only" />
    <Label
      htmlFor={id}
      className={cn(
        "grid min-h-24 cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-md border border-dashed border-input bg-card p-4 transition-colors hover:border-primary hover:bg-secondary peer-aria-[invalid=true]:border-destructive peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 sm:grid-cols-[auto_minmax(0,1fr)_auto]",
        disabled && "pointer-events-none opacity-50"
      )}
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border bg-card text-primary shadow-sm">
        <Upload size={19} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold [overflow-wrap:anywhere]">{fileName || prompt}</span>
        <span id={`${id}-help`} className="mt-1 block text-sm leading-5 text-muted-foreground">{description}</span>
      </span>
      <span className="col-start-2 text-sm font-medium text-primary sm:col-start-auto">{fileName ? "Replace" : "Browse"}</span>
    </Label>
  </div>
);

interface WorkspaceTextFieldProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  id: string;
  label: string;
  description?: string;
}

const WorkspaceTextField = React.forwardRef<HTMLTextAreaElement, WorkspaceTextFieldProps>(
  ({ id, label, description, className, "aria-describedby": describedBy, ...props }, ref) => (
    <div className="grid min-w-0 gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Textarea
        {...props}
        ref={ref}
        id={id}
        aria-describedby={[describedBy, description && `${id}-help`].filter(Boolean).join(" ") || undefined}
        className={cn("min-h-72 resize-y border-input bg-card text-base leading-7 focus-visible:border-primary", className)}
      />
      {description && <p id={`${id}-help`} className="text-sm leading-5 text-muted-foreground">{description}</p>}
    </div>
  )
);
WorkspaceTextField.displayName = "WorkspaceTextField";

interface WorkspaceInputFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  description?: string;
}

const WorkspaceInputField = React.forwardRef<HTMLInputElement, WorkspaceInputFieldProps>(
  ({ id, label, description, className, "aria-describedby": describedBy, ...props }, ref) => (
    <div className="grid min-w-0 gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input {...props} ref={ref} id={id}
        aria-describedby={[describedBy, description && `${id}-help`].filter(Boolean).join(" ") || undefined}
        className={cn("min-h-11 border-input bg-card text-base focus-visible:border-primary read-only:bg-muted/30", className)}/>
      {description && <p id={`${id}-help`} className="text-sm leading-5 text-muted-foreground">{description}</p>}
    </div>
  )
);
WorkspaceInputField.displayName = "WorkspaceInputField";

interface WorkspaceMetricProps extends React.HTMLAttributes<HTMLDivElement> {
  label: string;
  value: React.ReactNode;
  detail?: React.ReactNode;
  tone?: WorkflowTone;
}

const WorkspaceMetric = React.forwardRef<HTMLDivElement, WorkspaceMetricProps>(
  ({ className, label, value, detail, tone = "neutral", ...props }, ref) => (
    <div ref={ref} className={cn("min-w-0 rounded-md border p-3 [overflow-wrap:anywhere]", metricTones[tone], className)} {...props}>
      <p className="text-sm leading-5 opacity-80">{label}</p>
      <p className="mt-1 text-2xl font-semibold leading-8 tabular-nums">{value}</p>
      {detail && <p className="mt-1 text-sm leading-5 opacity-80">{detail}</p>}
    </div>
  )
);
WorkspaceMetric.displayName = "WorkspaceMetric";

interface WorkspaceEmptyStateProps extends React.HTMLAttributes<HTMLDivElement> {
  icon?: React.ReactNode;
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  tone?: WorkflowTone;
}

const WorkspaceEmptyState = React.forwardRef<HTMLDivElement, WorkspaceEmptyStateProps>(
  ({ className, icon, title, description, actions, tone = "neutral", ...props }, ref) => (
    <div
      ref={ref}
      className={cn("rounded-lg border p-6 text-center shadow-sm", panelTones[tone], className)}
      {...props}
    >
      {icon && (
        <div className={cn("mx-auto flex h-12 w-12 items-center justify-center rounded-lg border shadow-sm", iconTones[tone])}>
          {icon}
        </div>
      )}
      <p className="mt-4 font-semibold">{title}</p>
      {description && <div className="mx-auto mt-2 max-w-xl text-sm leading-6">{description}</div>}
      {actions && <div className="mt-4 flex flex-col items-center justify-center gap-2 sm:flex-row sm:flex-wrap">{actions}</div>}
    </div>
  )
);
WorkspaceEmptyState.displayName = "WorkspaceEmptyState";

interface WorkspaceStatusNoteProps extends React.HTMLAttributes<HTMLDivElement> {
  icon?: React.ReactNode;
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  tone?: WorkflowTone;
}

const WorkspaceStatusNote = React.forwardRef<HTMLDivElement, WorkspaceStatusNoteProps>(
  ({ className, icon, title, description, actions, tone = "neutral", role, ...props }, ref) => (
    <div
      ref={ref}
      role={role ?? (tone === "danger" ? "alert" : "status")}
      aria-atomic="true"
      className={cn("min-w-0 rounded-md border p-4 [overflow-wrap:anywhere]", panelTones[tone], className)}
      {...props}
    >
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          {icon && (
            <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-md border shadow-sm", iconTones[tone])}>
              {icon}
            </span>
          )}
          <div className="min-w-0">
            <p className="font-semibold">{title}</p>
            {description && <div className="mt-1 text-sm leading-6">{description}</div>}
          </div>
        </div>
        {actions && <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">{actions}</div>}
      </div>
    </div>
  )
);
WorkspaceStatusNote.displayName = "WorkspaceStatusNote";

interface SavedWorkCardProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  meta?: React.ReactNode;
  status?: React.ReactNode;
  summary?: React.ReactNode;
  actions?: React.ReactNode;
}

const SavedWorkCard = React.forwardRef<HTMLDivElement, SavedWorkCardProps>(
  ({ className, title, meta, status, summary, actions, children, ...props }, ref) => (
    <div ref={ref} className={cn("min-w-0 rounded-lg border bg-card p-4 shadow-sm", className)} {...props}>
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h3 className="break-words font-semibold leading-6">{title}</h3>
          {meta && <div className="mt-1 text-xs leading-5 text-muted-foreground">{meta}</div>}
        </div>
        {status && <div className="shrink-0">{status}</div>}
      </div>
      {summary && <div className="mt-3 text-sm leading-6 text-muted-foreground">{summary}</div>}
      {children}
      {actions && <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">{actions}</div>}
    </div>
  )
);
SavedWorkCard.displayName = "SavedWorkCard";

interface WorkspaceDockAction {
  label: string;
  icon?: React.ReactNode;
  onClick: () => void;
  variant?: WorkflowActionVariant;
  disabled?: boolean;
}

interface WorkspaceActionDockProps {
  title: string;
  description: string;
  primaryAction: WorkspaceDockAction;
  secondaryActions?: WorkspaceDockAction[];
  width?: "standard" | "wide";
}

const WorkspaceActionDock = ({
  title,
  description,
  primaryAction,
  secondaryActions = [],
  width = "standard",
}: WorkspaceActionDockProps) => (
  <div
    role="region"
    aria-label="Result actions"
    className="workspace-action-dock fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 shadow-[0_-4px_16px_-12px_rgba(0,0,0,0.2)] backdrop-blur lg:left-[var(--workspace-nav-width,0rem)]"
  >
    <div className={cn("container py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]", width === "wide" ? "max-w-7xl" : "max-w-6xl")}>
    <div className="flex min-w-0 flex-wrap items-center gap-3">
      <div className="sr-only sm:not-sr-only sm:min-w-0 sm:flex-1">
        <p className="truncate text-sm font-semibold sm:text-base">{title}</p>
        <p className="hidden truncate text-sm text-muted-foreground sm:block">{description}</p>
      </div>

      <div className="hidden max-w-full flex-wrap items-center justify-end gap-2 sm:flex">
        {secondaryActions.map((action) => (
          <Button
            key={action.label}
            type="button"
            variant={action.variant || "outline"}
            className="min-h-10 h-auto max-w-full gap-2 whitespace-normal text-left"
            onClick={action.onClick}
            disabled={action.disabled}
          >
            {action.icon}
            {action.label}
          </Button>
        ))}
        <Button
          type="button"
          variant={primaryAction.variant || "default"}
          className="min-h-10 h-auto max-w-full gap-2 whitespace-normal text-left"
          onClick={primaryAction.onClick}
          disabled={primaryAction.disabled}
        >
          {primaryAction.icon}
          {primaryAction.label}
        </Button>
      </div>

      <div className="flex w-full min-w-0 items-center gap-2 sm:hidden">
        <Button
          type="button"
          variant={primaryAction.variant || "default"}
          className="min-h-10 h-auto min-w-0 flex-1 gap-2 whitespace-normal text-left [overflow-wrap:anywhere] [&>svg]:shrink-0"
          onClick={primaryAction.onClick}
          disabled={primaryAction.disabled}
        >
          {primaryAction.icon}
          <span>{primaryAction.label}</span>
        </Button>
        {secondaryActions.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="outline" size="icon" aria-label="More report actions" title="More report actions">
                <MoreHorizontal size={18} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" side="top" className="max-h-[60dvh] w-64 max-w-[calc(100vw-2rem)] overflow-y-auto">
              <DropdownMenuLabel>More actions</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {secondaryActions.map((action) => (
                <DropdownMenuItem key={action.label} disabled={action.disabled} onSelect={action.onClick}>
                  {action.icon}
                  <span className="min-w-0 [overflow-wrap:anywhere]">{action.label}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
    </div>
  </div>
);

const WorkspaceCountBadge = ({ count, label = "recent" }: { count: number; label?: string }) => (
  <Badge variant="outline" className="bg-info-muted text-info-foreground">
    {count} {label}
  </Badge>
);

export {
  DocumentUploadField,
  SavedWorkCard,
  WorkspaceActionDock,
  WorkspaceCountBadge,
  WorkspaceEmptyState,
  WorkspaceMetric,
  WorkspaceSectionHeader,
  WorkspaceStatusNote,
  WorkspaceTextField,
  WorkspaceInputField,
};
export type { WorkflowTone, WorkspaceDockAction };
