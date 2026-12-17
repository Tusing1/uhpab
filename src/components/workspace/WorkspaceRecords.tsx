import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type WorkspaceRecordColumn<T> = {
  key: string;
  label: string;
  className?: string;
  render: (record: T) => ReactNode;
};

export function WorkspaceRecords<T>({ id, label, records, columns, recordKey, wide = false }: {
  id?: string;
  label: string;
  records: T[];
  columns: WorkspaceRecordColumn<T>[];
  recordKey: (record: T) => string;
  wide?: boolean;
}) {
  return <table id={id} tabIndex={-1} role="table" className={cn('block w-full min-w-0 scroll-mt-24 border-collapse text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring', wide ? 'xl:table xl:table-fixed' : 'md:table md:table-fixed')}>
    <caption className="sr-only">{label}</caption>
    <thead role="rowgroup" className={cn('sr-only', wide ? 'xl:not-sr-only xl:table-header-group' : 'md:not-sr-only md:table-header-group')}>
      <tr role="row" className="border-b bg-muted/40">
        {columns.map(column => <th role="columnheader" scope="col" key={column.key} className={cn('px-3 py-2.5 text-left font-semibold [overflow-wrap:anywhere] text-muted-foreground', column.className)}>{column.label}</th>)}
      </tr>
    </thead>
    <tbody role="rowgroup" className={cn('block', wide ? 'xl:table-row-group' : 'md:table-row-group')}>
      {records.map(record => <tr role="row" key={recordKey(record)} className={cn('grid min-w-0 gap-3 border-b py-4', wide ? 'xl:table-row xl:py-0 xl:hover:bg-muted/20' : 'md:table-row md:py-0 md:hover:bg-muted/20')}>
        {columns.map(column => <td role="cell" key={column.key} className={cn('block min-w-0 break-words px-1 align-top [overflow-wrap:anywhere]', wide ? 'xl:table-cell xl:px-3 xl:py-4' : 'md:table-cell md:px-3 md:py-4', column.className)}>
          <span aria-hidden="true" className={cn('mb-1 block text-xs font-semibold text-muted-foreground', wide ? 'xl:hidden' : 'md:hidden')}>{column.label}</span>
          {column.render(record)}
        </td>)}
      </tr>)}
    </tbody>
  </table>;
}

export function WorkspacePagination({ page, total, pageSize, onPageChange, resultsId, noun = 'items', singularNoun }: {
  page: number;
  total: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  noun?: string;
  singularNoun?: string;
  resultsId?: string;
}) {
  if (!total) return null;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(page, 1), pages);
  const changePage = (next: number) => {
    onPageChange(next);
    if (resultsId) requestAnimationFrame(() => {
      const results = document.getElementById(resultsId);
      results?.focus({ preventScroll: true });
      results?.scrollIntoView({ block: 'start' });
    });
  };
  return <nav aria-label={`${noun} pages`} className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-t py-4">
    <p role="status" className="text-sm tabular-nums text-muted-foreground">{(current - 1) * pageSize + 1}-{Math.min(current * pageSize, total)} of {total} {total === 1 ? singularNoun || noun : noun}</p>
    {pages > 1 && <div className="flex items-center gap-2">
      <Button type="button" variant="outline" size="icon" className="h-11 w-11" aria-label="Previous page" title="Previous page" disabled={current === 1} onClick={() => changePage(current - 1)}><ChevronLeft size={18}/></Button>
      <span className="text-sm tabular-nums">Page {current} of {pages}</span>
      <Button type="button" variant="outline" size="icon" className="h-11 w-11" aria-label="Next page" title="Next page" disabled={current === pages} onClick={() => changePage(current + 1)}><ChevronRight size={18}/></Button>
    </div>}
  </nav>;
}
