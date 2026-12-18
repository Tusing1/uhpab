import { useId, useState } from 'react';
import { ArrowDown, PenLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { MarkingGuideSection } from '@/data/markingGuide';
import type { StoredAnalysisRecord } from '@/lib/documentAnalysisStore';
import { markingPassage } from '@/lib/markingImprovement';
import { criterionMarkLabel, markingAllocation } from '@/lib/markingPresentation';
import type { RubricCriterionScore, RubricScore } from '@/utils/documentAnalysis/types';

const chapters: Record<string, number> = {
  introduction: 1, literature: 2, methodology: 3, results: 4, discussion: 5,
};

const manual = new Set(['apa-format', 'similarity-report', 'maps-pictures']);

const savedTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Kampala', day: 'numeric', month: 'short', year: 'numeric',
  hour: '2-digit', minute: '2-digit', second: '2-digit',
});

// Pasted checks share one storage filename. Distinguish them without exposing
// any words from the document or changing its fingerprint or saved metadata.
export function savedCheckTitle(record: Pick<StoredAnalysisRecord, 'fileName' | 'documentType' | 'component' | 'createdAt'>) {
  if (record.fileName !== 'pasted-marking-guide-text.txt') return record.fileName;
  const type = record.documentType === 'proposal' ? 'Proposal' : 'Report';
  const part = record.component === 'full' ? 'Full document' : record.component === 'preliminary'
    ? 'Preliminary pages' : record.component.charAt(0).toUpperCase() + record.component.slice(1);
  const date = new Date(record.createdAt);
  return [type, part, Number.isNaN(date.getTime()) ? 'Pasted text' : savedTime.format(date)].join(' · ');
}

export function reviewPassage(item: RubricCriterionScore, structural: boolean) {
  // These snippets are computed diagnostics, not the student's own words.
  if (structural && ['reference-count', 'table-of-contents', 'list-of-tables'].includes(item.id)) return null;
  return markingPassage(item);
}

function cue(item: RubricCriterionScore) {
  if (manual.has(item.id)) return 'Check original';
  if (item.found?.length) return 'Text found';
  if (item.guidance.startsWith('Heading cue only')) return 'Heading only';
  return 'No clear text match';
}

const corrections: Record<string, string> = {
  objectives: 'State measurable objectives that answer the study question.',
  'problem-statement': 'Describe the local problem, its scale and the gap your study addresses.',
  'research-questions': 'Match each research question to a specific objective.',
  'objective-based-literature': 'Group the studies you reviewed by objective and identify the evidence gap.',
  'study-design': 'Name the study design and explain why it fits the research questions.',
  'sample-size': 'Explain how the sample size was determined and justify the assumptions.',
  ethics: 'Describe permissions, consent and how participant information is protected.',
  'tables-figures': 'Match each table or figure to an objective and check the values against your data.',
  'results-interpretation': 'Explain what the results mean for each study objective.',
  'discussion-objectives': 'Relate each finding to its objective and compare it with earlier studies.',
  'reference-count': 'Match citations to the reference list and check the minimum of 20 distinct sources.',
};

function reveal(id: string) {
  const row = document.getElementById(id);
  const group = row?.closest('details');
  if (group) group.open = true;
  row?.focus({ preventScroll: true });
  row?.scrollIntoView({ block: 'center' });
}

type Props = {
  rubric: RubricScore;
  guide: MarkingGuideSection[];
  improve: (title: string, item: RubricCriterionScore) => void;
};

export function DocumentChecklist({ rubric, guide, improve }: Props) {
  const prefix = useId();
  const structural = rubric.assessmentMode === 'structural';
  const [pendingOnly, setPendingOnly] = useState(false);
  const groups = rubric.sections.map(section => {
    const chapter = chapters[section.id];
    const title = chapter ? `Chapter ${chapter}: ${section.title}` : section.title;
    const standards = guide.find(group => group.id === section.id)?.criteria;
    const rows = section.criteria.map(item => {
      const id = `${prefix}-${section.id}-${item.id}`;
      const needsCheck = structural ? !item.found?.length : item.status !== 'met' || item.assessmentState === 'unassessable';
      const action = structural
        ? corrections[item.id] || standards?.find(entry => entry.id === item.id)?.guidance || 'Check this section against the original document.'
        : item.improvements?.[0] || item.missing?.[0] || item.guidance;
      return { id, item, title, action, needsCheck, chapter };
    });
    return { section, title, rows, pending: rows.filter(row => row.needsCheck) };
  });

  // Prioritise substantive chapter gaps over front matter and visual checks.
  const priority = groups.flatMap(group => group.pending).sort((a, b) => {
    if (!structural) return (b.item.marks - b.item.awarded) - (a.item.marks - a.item.awarded);
    return Number(!!b.chapter) - Number(!!a.chapter)
      || Number(manual.has(a.item.id)) - Number(manual.has(b.item.id))
      || Number(!!corrections[b.item.id]) - Number(!!corrections[a.item.id])
      || b.item.marks - a.item.marks;
  });
  const unique = priority.filter((row, index) => priority.findIndex(other => other.action === row.action) === index);
  const firstPerGroup = unique.filter((row, index) => unique.findIndex(other => other.title === row.title) === index);
  const fixes = [...firstPerGroup, ...unique.filter(row => !firstPerGroup.includes(row))].slice(0, 3);

  return <div className="min-w-0 space-y-4 text-sm [overflow-wrap:anywhere]">
    {!!fixes.length && <section aria-labelledby={prefix + '-fixes'}>
      <h3 id={prefix + '-fixes'} className="font-semibold">Fixes to check first</h3>
      <ol className="mt-2 divide-y border-y">
        {fixes.map(({ id, action, chapter, title, item }, index) => (
          <li key={id}>
            <button type="button" onClick={() => reveal(id)}
              className="flex min-h-11 w-full items-start gap-2 py-2 text-left hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring">
              <span className="font-semibold text-primary">{index + 1}.</span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-medium text-primary">{chapter ? 'Chapter ' + chapter : title} · {item.label}</span>
                {action}
              </span>
              <ArrowDown size={15} aria-hidden className="mt-1 shrink-0 text-primary" />
            </button>
          </li>
        ))}
      </ol>
    </section>}
    {structural && priority.length > 0 && priority.length < groups.reduce((count, group) => count + group.rows.length, 0) && (
      <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md bg-muted px-3 py-2 font-medium">
        <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={pendingOnly} onChange={event => setPendingOnly(event.target.checked)} />
        Only show items to check ({priority.length})
      </label>
    )}
    <div className="divide-y">
      {groups.map(({ section, rows, title, pending }) => {
        if (pendingOnly && pending.length === 0) return null;
        const marks = markingAllocation(section, structural);
        return <details key={section.id} className="min-w-0" open={groups.length === 1 || undefined}>
          <summary className="min-h-11 cursor-pointer py-3 font-semibold marker:text-primary">
            {title}
            <span className="mt-1 block text-xs font-normal text-muted-foreground">
              {structural ? `${rows.length} ${rows.length===1?'criterion':'criteria'} · ${pending.length} to check`
                : `${marks.awarded} awarded · ${marks.pending} pending · ${marks.withheld} withheld / ${marks.total}`}
            </span>
          </summary>
          <ul className="divide-y border-t">
            {(pendingOnly ? pending : rows).map(({ id, item, needsCheck, action }) => (
              <li key={id} id={id} tabIndex={-1} className="min-w-0 scroll-mt-24 space-y-2 py-3 focus:outline focus:outline-2 focus:outline-ring">
                <h4 className="font-medium leading-5">{item.label}</h4>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className={needsCheck ? 'rounded bg-warning-muted px-2 py-1 text-warning-foreground' : 'rounded bg-primary/10 px-2 py-1 text-primary'}>
                    {structural ? cue(item) : criterionMarkLabel(item)}
                  </span>
                  {item.pageNumber && <span>Page {item.pageNumber}</span>}
                </div>
                {!!item.found?.length && <ul className="space-y-1 border-l-2 border-primary/40 pl-3 text-muted-foreground">
                  {item.found.map((finding, i) => <li key={i}>{finding}</li>)}
                </ul>}
                {!item.found?.length && item.evidenceSnippet && <p className="text-muted-foreground">{item.evidenceSnippet}</p>}
                {structural && needsCheck && <p>{action}</p>}
                {!structural && <>
                  {needsCheck && !item.missing?.length && <p>{item.guidance}</p>}
                  {!!item.missing?.length && <div><strong>{item.assessmentState === 'unassessable' ? 'Check manually' : 'Missing or weak'}</strong>
                    <ul className="list-disc pl-5">{item.missing.map((text, i) => <li key={i}>{text}</li>)}</ul></div>}
                  {!!item.improvements?.length && <div><strong>Required improvement</strong>
                    <ul className="list-disc pl-5">{item.improvements.map((text, i) => <li key={i}>{text}</li>)}</ul></div>}
                </>}
                {item.status !== 'met' && reviewPassage(item, structural) && (
                  <Button type="button" variant="outline" size="sm" aria-label={'Improve ' + item.label} onClick={() => improve(section.title, item)}>
                    <PenLine size={14} />Improve
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </details>;
      })}
    </div>
  </div>;
}
