import { objectiveKey, type ReviewGroup } from '@/lib/literatureNotes';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { traceReport } from '@/lib/reportTrace';

type Props = {
  chapters: Record<string,unknown>;
  section: string;
  component: string;
  disabled: boolean;
  onNavigate: (section:string, component:string)=>void;
};

export default function ReportTrace({chapters,section,component,disabled,onNavigate}: Props) {
  const [open,setOpen]=useState(false);
  const [selected,setSelected]=useState(0);
  const rows=open ? traceReport(chapters) : [];
  const row=rows[selected] || rows[0];
  const group:ReviewGroup|undefined=row && Array.isArray(chapters._literatureNotes)?chapters._literatureNotes.find(g=>objectiveKey(g.objective)===objectiveKey(row.objective)):undefined;
  return <details className="min-w-0 max-w-full text-sm [overflow-wrap:anywhere]" onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer font-medium text-primary">Trace findings by objective</summary>
    {open && <fieldset disabled={disabled} className="min-w-0 space-y-3 border-l-2 border-primary/40 pl-3">
      {!row ? <>
        <p>Start with the specific objectives in Chapter One. You can then compare each finding with your discussion, conclusion and recommendation.</p>
        <Button type="button" variant="outline" onClick={()=>onNavigate('chapter1','specificObjectives')}>Open specific objectives</Button>
      </> : <>
        <p className="text-muted-foreground">These are possible matches from your report. Check the meaning against your data. Numbered headings such as “Objective 1” help group paragraphs.</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Choose an objective">
          {rows.map(item=><Button key={item.number} type="button" variant={row.number===item.number?'default':'outline'}
            className="min-h-11 px-3" aria-pressed={row.number===item.number} onClick={()=>setSelected(item.number - 1)}>
            Objective {item.number}{(item.unsupported || item.newFigures.length > 0) && <span className="text-xs"> · Check</span>}
          </Button>)}
        </div>
        <div role="status" className="space-y-2">
          <p className="font-medium">{row.objective}</p>
          <p>{row.message}</p>
          {row.results.map((result,i)=><details key={i}>
            <summary className="cursor-pointer py-2">{result.label} · Total {result.total}</summary>
            <strong>{result.title}</strong><p>{result.note}</p>
            {result.rows.map(r=><p key={r.label}>{r.label}: {r.frequency}/{result.total} ({r.percentage}%)</p>)}
          </details>)}
          {!!row.results.length && <p>Check category labels and denominators. Matching percentages alone do not confirm a claim.</p>}
        </div>
        {section==='chapter5' && <details key={'compare'+row.number} className="space-y-2 rounded-md bg-muted p-3">
          <summary className="cursor-pointer font-medium">Discuss this finding</summary>
          <p>Start with one result for this objective. State its denominator or identify the supporting theme.</p>
          {group?.findings.filter(f=>f.location.trim() && f.finding.trim() && Array.isArray(chapters._sourcesLibrary) && chapters._sourcesLibrary.some(s=>s.id===f.sourceId)).map((f,i)=>
            <blockquote key={i} className="border-l-2 pl-2">{f.finding}<footer>{f.sourceLabel} · {f.location}</footer></blockquote>)}
          {group?.comparison && <p>Chapter Two comparison · {group.comparison}</p>}
          {group?.gap && <p>Earlier gap · {group.gap}</p>}
          <p>Compare the result with a verified study. Cite it and explain how differences in setting or sampling might matter. Avoid claiming a cause from a descriptive result.</p>
          <p>Recommend one feasible action. Name who could take it, which finding supports it and how to check progress.</p>
          <Button type="button" variant="outline" onClick={()=>onNavigate('chapter2','body')}>Review literature</Button>
        </details>}
        <ol className="divide-y">{row.steps.map(step=>{
          const current=step.section===section && step.component===component;
          return <li className="space-y-1 py-2" key={step.component}>
            <p className="font-semibold">{step.label}{current && ' · Current section'}</p>
            {step.text ? <details key={row.number}>
              <summary className="cursor-pointer py-3 text-primary">{step.numbered?'Read under objective heading':'Read possible wording match'}</summary>
              <blockquote className="whitespace-pre-line border-l-2 pl-3">{step.text}</blockquote>
            </details> : <p>{step.empty?'No usable text found in this section.':'No clear match. Check for different wording.'}</p>}
            <p className="text-muted-foreground">{step.prompt}</p>
            {!current && <Button type="button" variant="link" className="min-h-11 px-0" onClick={()=>onNavigate(step.section,step.component)}>Open {step.label.toLowerCase()}</Button>}
          </li>;
        })}</ol>
      </>}
    </fieldset>}
  </details>;
}
