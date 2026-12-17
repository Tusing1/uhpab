import React from 'react';
import { Link } from 'react-router-dom';
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import type { WorkspaceCrumb } from '@/lib/workspaceNavigation';

export function WorkspaceBreadcrumbs({ items }: { items: WorkspaceCrumb[] }) {
  return <Breadcrumb aria-label="Workspace location" className="min-w-0">
    <BreadcrumbList className="flex-nowrap gap-2 sm:gap-2">
      {items.map((item, index) => <React.Fragment key={`${item.to || 'current'}-${index}`}>
        {index > 0 && <BreadcrumbSeparator className="hidden shrink-0 text-muted-foreground sm:block" />}
        <BreadcrumbItem className={item.to ? 'hidden min-w-0 sm:inline-flex' : 'min-w-0 flex-auto'}>
          {item.to
            ? <BreadcrumbLink asChild className="inline-flex min-h-10 min-w-0 items-center rounded-sm text-sm hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"><Link to={item.to} title={item.label}><span className="truncate">{item.label}</span></Link></BreadcrumbLink>
            : <BreadcrumbPage className="block truncate text-sm font-semibold text-foreground" title={item.label}>{item.label}</BreadcrumbPage>}
        </BreadcrumbItem>
      </React.Fragment>)}
    </BreadcrumbList>
  </Breadcrumb>;
}
