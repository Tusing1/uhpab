import { ArrowRight, BookOpenCheck, ChevronRight } from 'lucide-react';
import { citationLabel, type StudentPlan, type PlanStep } from '@/lib/studentPlan';
import { Progress } from '@/components/ui/progress';

type Props = { plan: StudentPlan; open: (step: PlanStep) => void; disabled?: boolean; current?: string };

export function NextTask({plan, open, disabled, current}: Props) {
  const step = plan.next;
  const here = step && current === step.section + '.' + step.component;
  return <div className="min-w-0 space-y-2 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm">
    <div className="flex flex-wrap items-baseline justify-between gap-1">
      <strong>{plan.drafted + plan.reviewed} of {plan.steps.length} sections filled</strong>
      <span className="text-muted-foreground">{plan.reviewed} of {plan.steps.length} self-reviewed</span>
    </div>
    <Progress value={100*(plan.drafted+plan.reviewed)/Math.max(plan.steps.length,1)} aria-label="Filled sections" className="h-1.5" />
    {step ? <button type="button" disabled={disabled}
      className="flex min-h-11 w-full items-center justify-between gap-3 rounded-md text-left font-medium text-primary hover:underline disabled:opacity-60"
      onClick={() => open(step)}>
      <span className="min-w-0 break-words">{here ? 'Continue here' : step.status === 'Empty' ? 'Start' : 'Check'} · {step.label}</span>
      <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
    </button> : <p>Review the submission checks and your exported document.</p>}
  </div>;
}

export function StudentChecks({plan, open, disabled}: Props) {
  const {audit, refs, remaining, missing} = plan;
  const issues = Number(audit.matchedCount < 20) + missing.length + audit.incomplete.length + audit.repeated.length + audit.unused.length;
  const go = (step: PlanStep, label: string, note?: string) =>
    <button type="button" disabled={disabled} onClick={() => open(step)}
      className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md py-2 text-left text-primary hover:underline disabled:opacity-50">
      <span className="min-w-0 [overflow-wrap:anywhere]">{label}{note && <span className="block text-xs text-muted-foreground">{note}</span>}</span>
      <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
    </button>;
  return <div className="min-w-0 space-y-3 text-sm leading-6">
    <p className="text-muted-foreground">Use these checks before sharing your draft. Your supervisor and school decide what applies. A review tick records your own check.</p>
    <details className="border-b pb-2">
      <summary className="min-h-11 cursor-pointer py-2 font-semibold">Sections to check ({remaining.length})</summary>
      {remaining.length === 0 && <p>All sections have a current self-review.</p>}
      <p className="text-muted-foreground">Check which lists and appendices apply to your study. Leave out irrelevant material.</p>
      <ul className="divide-y">{remaining.map(s => <li key={s.section + '.' + s.component}>{go(s, s.label, s.status)}</li>)}</ul>
    </details>
    <details className="border-b pb-2">
      <summary className="min-h-11 cursor-pointer py-2 font-semibold">Citations and references ({!audit.citations.length ? 'check evidence' : issues + ' to check'})</summary>
      <p>{audit.citations.length} distinct author–year citations detected. Check spelling, dates and the original source for each claim. Automated matching can miss variants.</p>
      <p className={audit.matchedCount<20?'font-medium':''}>{audit.matchedCount} of 20 required references matched to citations. Repeated mentions and uncited entries do not count.</p>
      {!audit.citations.length && <p className="mt-2 font-medium">No author–year citations detected. Check the evidence in your background and literature review.</p>}
      {missing.length > 0 && <><h4 className="mt-3 font-semibold">No complete matching reference</h4>
        {missing.map(({citation,step}) => <div key={citation.key}>{go(step,citationLabel(citation),step.label)}</div>)}</>}
      {audit.incomplete.map((item,i) => <div key={'entry'+i}>{go(refs,item.slice(0,100),'Check missing details or APA formatting')}</div>)}
      {audit.repeated.map(key => <div key={key}>{go(refs,key.replace(':',', '),'Same author and year. Check duplicates or year suffixes.')}</div>)}
      {audit.unused.map((item,i) => <div key={'unused'+i}>{go(refs,item.slice(0,100),'No matching citation detected. Check before removing.')}</div>)}
      {go(refs,'Open references','Use Sources to add details from the original publication.')}
    </details>
    <div className="space-y-2">
      <h4 className="flex items-center gap-2 font-semibold"><BookOpenCheck size={18} aria-hidden="true" />Final checks by hand</h4>
      <ul className="list-disc space-y-1 pl-5">
        <li>Match each objective to its question and method{plan.chapters.some(s => s.section === 'chapter4') ? ', findings and conclusion' : ''}.</li>
        <li>Confirm permissions and remove participant identifiers, including those in attachments.</li>
        <li>Open the exported file. Check the cover, headings, page numbers, tables, references and required signatures.</li>
        <li>Resolve supervisor comments and confirm your school’s submission instructions.</li>
      </ul>
    </div>
  </div>;
}
