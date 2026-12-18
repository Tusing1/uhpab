import * as React from "react";

import { cn } from "@/lib/utils";

type WorkspacePageWidth = "standard" | "wide";
type WorkspaceDockPadding = "none" | "standard" | "expanded";
type WorkspaceHeaderTone = "neutral" | "info" | "success" | "warning" | "danger";

const pageWidths: Record<WorkspacePageWidth, string> = {
  standard: "max-w-6xl",
  wide: "max-w-7xl",
};

const dockPadding: Record<WorkspaceDockPadding, string> = {
  none: "pb-8 lg:pb-10",
  standard: "pb-36 sm:pb-48",
  expanded: "pb-36 sm:pb-56",
};

const toneClasses: Record<WorkspaceHeaderTone, string> = {
  neutral: "text-muted-foreground",
  info: "text-info",
  success: "text-success",
  warning: "text-warning",
  danger: "text-destructive",
};

interface WorkspacePageProps extends React.HTMLAttributes<HTMLDivElement> {
  width?: WorkspacePageWidth;
  dockPadding?: WorkspaceDockPadding;
}

const WorkspacePage = React.forwardRef<HTMLDivElement, WorkspacePageProps>(
  ({ className, width = "standard", dockPadding: dock = "none", ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        "workspace-page container min-w-0 pt-5 sm:pt-6 lg:pt-8",
        pageWidths[width],
        dockPadding[dock],
        className
      )}
      {...props}
    />
  )
);
WorkspacePage.displayName = "WorkspacePage";

interface WorkspacePageHeaderProps extends React.HTMLAttributes<HTMLElement> {
  eyebrow: string;
  title: string;
  description: string;
  tone?: WorkspaceHeaderTone;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  aside?: React.ReactNode;
}

const WorkspacePageHeader = React.forwardRef<HTMLElement, WorkspacePageHeaderProps>(
  (
    {
      className,
      eyebrow,
      title,
      description,
      tone = "neutral",
      icon,
      actions,
      aside,
      children,
      ...props
    },
    ref
  ) => (
    <section ref={ref} className={cn("workspace-page-header", className)} {...props}>
      <div
        className={cn(
          "workspace-page-heading grid min-w-0 gap-4"
        )}
        data-has-aside={aside ? true : undefined}
      >
        <div className="workspace-title-group min-w-0">
          <div className="workspace-intro">
            <p className={cn("flex items-center gap-2 text-sm font-semibold", toneClasses[tone])}>
              {icon && <span aria-hidden="true" className="shrink-0">{icon}</span>}
              <span>{eyebrow}</span>
            </p>
            <h1 className="mt-1.5 text-balance [overflow-wrap:anywhere] text-2xl font-semibold leading-8 sm:text-3xl">{title}</h1>
            <p className="mt-1.5 max-w-[68ch] [overflow-wrap:anywhere] text-sm leading-6 text-muted-foreground">{description}</p>
          </div>
          {children}
          {actions && <div className="workspace-header-actions mt-4 flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap">{actions}</div>}
        </div>
        {aside && <div className="workspace-header-summary min-w-0 max-w-full">{aside}</div>}
      </div>
    </section>
  )
);
WorkspacePageHeader.displayName = "WorkspacePageHeader";

export { WorkspacePage, WorkspacePageHeader };
export type { WorkspaceDockPadding, WorkspaceHeaderTone, WorkspacePageWidth };
