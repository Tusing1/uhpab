import { companion } from '@/lib/researchCompanion';
import { Assessment, FinalChecks } from './SubmissionReview';
import { practiceGuide, reviewRecord, submissionIssues, type Ratings } from '@/lib/submissionReview';
import type { Project } from '@/types';
import { invitationCount, reviewChecklist } from '@/lib/researchQuality';
import { useMemo, useState } from 'react';
import { ArrowRight, ClipboardCheck } from 'lucide-react';
import { categories, researchQuality, sampleArithmetic, type Advice } from '@/lib/researchQuality';
import type { PlanStep, StudentPlan } from '@/lib/studentPlan';

type Props = {
  project: Parameters<typeof researchQuality>[0];
  plan: StudentPlan;
  open: (step: PlanStep) => void;
  disabled?: boolean;
  editTitle: () => void;
  pending?: boolean;
  proposal?: Project;
};

function SampleCheck({target}: {target?:number}) {
  const [percent,setPercent] = useState('');
  const [margin,setMargin] = useState('');
  const [confidence,setConfidence] = useState('95');
  const result = sampleArithmetic(percent,margin,confidence);
  const [rate,setRate]=useState('');
  const invitations=result && invitationCount(result.n,rate);
  const field = 'mt-1 block min-h-11 w-full rounded-md border bg-background px-2 text-base';
  return <details className="rounded-lg border bg-card px-3 open:pb-3">
    <summary className="min-h-11 cursor-pointer py-3 font-medium">Check sample-size arithmetic</summary>
    <div className="space-y-3">
      <p>For a single proportion with simple random sampling, a large population and a normal approximation. Use assumptions from your approved study plan.</p>
      <label className="block">Expected proportion (%)<input className={field} inputMode="decimal" value={percent} onChange={e=>setPercent(e.target.value)} /></label>
      <label className="block">Margin of error (percentage points)<input className={field} inputMode="decimal" value={margin} onChange={e=>setMargin(e.target.value)} /></label>
      <label className="block">Two-sided confidence level<select className={field} value={confidence} onChange={e=>setConfidence(e.target.value)}>
        {['90','95','99'].map(level=><option key={level} value={level}>{level}%</option>)}
      </select></label>
      <div role="status" className="rounded-md bg-muted p-3">
        {result ? <>
          <strong>Base sample · {result.n}</strong>
          <p>n = z² × p × (1 − p) / d²</p>
          <p>z = {result.z}, p = {Number(percent)/100}, d = {Number(margin)/100}. Round {Number(result.raw.toPrecision(8))} up to {result.n}.</p>
          {result.sparse && <p className="font-medium">Small expected counts. Ask a statistician whether the approximation applies.</p>}
          {target !== undefined && <p>Chapter Three states {target}. {target===result.n ? 'The counts match. Confirm your assumptions.' : 'Explain differences such as adjustments or a different method.'}</p>}
        </> : 'Enter both values as percentages greater than 0 and below 100.'}
      </div>
      <label className="block">Expected nonresponse (%, optional)<input className={field} inputMode="decimal" value={rate} onChange={e=>setRate(e.target.value)} /></label>
      {rate && result && <p role="status">{invitations ? 'Plan '+invitations+' invitations for '+result.n+' completed responses. Divide the base by the expected response fraction and round up. This is not actual enrolment.' : 'Enter a rate from 0 to below 100, up to four decimal places.'}</p>}
      <p>Excludes clustering and finite population adjustments. Use a design-specific method for comparisons or regression. These inputs stay in this panel.</p>
      <a className="text-primary underline" href="https://online.stat.psu.edu/stat200/Lesson08" target="_blank" rel="noopener noreferrer">Penn State STAT 200 · Section 8.1.2</a>
    </div>
  </details>;
}

function ReviewBody({project, proposal, plan, open, editTitle, disabled}:Props) {
  const result = useMemo(()=>{
    try { return researchQuality(project,plan); }
    catch { return null; }
  },[project.type,project.title,project.chapters,plan]);
  const [filter,setFilter]=useState('First steps');
  const [ratings,setRatings]=useState<Ratings>({});
  const [checks,setChecks]=useState<number[]>([]);
  const followUp=useMemo(()=>{
    if(filter!=='handoff')return [];
    try {return companion(project.chapters,plan,project.type==='report').actions;}
    catch {return null;}
  },[filter,project.chapters,plan,project.type]);
  const guide=useMemo(()=>practiceGuide(project.type,plan,ratings),[project.type,plan,ratings]);
  const hasSource=!!proposal?.chapters?.chapter1;
  const issues=useMemo(()=>filter==='assessment'||filter==='handoff'?submissionIssues(plan,project.title,proposal):[],[filter,plan,project.title,proposal]);
  if(!result) return <p role="alert">This draft could not be checked. Review the sections manually and keep a copy before editing.</p>;
  const {advice,topic,rows,target,blockers}=result;
  const fix=advice.filter(a=>a.priority==='Fix').length;
  const download=(
      <button type="button" className="min-h-11 rounded-md bg-primary px-3 text-primary-foreground" onClick={()=>{
        const tasks=followUp?.map(item=>'[ ] '+item.target.label+' | '+item.title+' | '+item.detail).join('\n') ?? 'Automatic checks unavailable. Review manually.';
        const url=URL.createObjectURL(new Blob([reviewChecklist(advice,plan),'\n\nResearch companion\n',tasks,'\n\n',reviewRecord(guide,issues,checks)],{type:'text/plain;charset=utf-8'}));
        const link=document.createElement('a');
        link.href=url; link.download='research-review-checklist.txt'; link.click();
        window.setTimeout(()=>URL.revokeObjectURL(url),60000);
      }}>Download checklist</button>
  );
  const subset=filter==='First steps'?advice.slice(0,3):advice.filter(a=>filter==='fix'?a.priority==='Fix':a.group===filter);
  const action=(a:Advice)=>a.editTitle?editTitle():open(a.target);
  return <div className="min-w-0 space-y-3 pb-4 leading-6 [overflow-wrap:anywhere]">
    <p>These prompts use your draft and saved notes. They cannot establish feasibility, verify claims or replace supervisor approval.</p>
    <div className="flex flex-wrap gap-x-4 gap-y-1 font-medium">
      <span>{fix} to fix</span><span>{advice.length-fix} to review</span><span>{blockers} export blockers</span>
    </div>
    <label className="block text-sm font-medium">Review area
      <select value={filter} onChange={e=>setFilter(e.target.value)} className="mt-1 min-h-11 w-full min-w-0 max-w-full truncate rounded-md border bg-background px-2 text-base sm:text-sm">
        <option>First steps</option>
        <option value="fix">All fixes ({fix})</option>
        <option value="assessment">Academic review</option>
        <option value="handoff">Submission checklist</option>
        {categories.map(group=><option key={group} value={group}>{group} ({advice.filter(a=>a.group===group).length})</option>)}
      </select>
    </label>
    {filter==='assessment' && <><Assessment guide={guide} ratings={ratings} setRatings={setRatings} issues={issues}
      open={open} disabled={disabled} proposal={hasSource} report={project.type==='report'} refs={plan.audit.keys.size}/>{download}</>}
    {filter===categories[0] && <>
      {topic && <dl className="space-y-2 rounded-md bg-muted p-3">{[['Study focus',topic.issue],['Participants',topic.population],['Setting',topic.setting]].map(([label,value])=>
        <div key={label}><dt className="font-medium">{label}</dt><dd>{value}</dd></div>)}</dl>}
      <p>Confirm access to the site, eligible participants, resources, time and permission with your supervisor.</p>
      {topic && <button type="button" disabled={disabled} className="min-h-11 text-primary underline" onClick={editTitle}>Review project title</button>}
    </>}
    {filter===categories[4] && <>
      {result.samplingRoute && <p><strong>{result.samplingRoute} wording detected. </strong>
        {result.samplingRoute==='Census' ? 'List the eligible population, invitations, exclusions and actual responses separately.' :
          result.samplingRoute==='Qualitative' ? 'Explain participant selection and when recruitment should stop. A proportion calculation is not required.' :
          'Explain each strand separately. Apply the calculator only to a suitable quantitative strand.'}</p>}
      {result.samplingRoute!=='Census' && result.samplingRoute!=='Qualitative' && <SampleCheck target={target}/>}
    </>}
    {filter==='handoff' && <div className="space-y-2">
      <p role="status">{blockers?'Resolve export blockers first.':!followUp?'Automatic checks unavailable. Review manually.':fix||followUp.some(i=>i.fix)?'Review the flagged fixes before submission.':plan.remaining.length?'Complete the section review below.':issues.length||followUp.length?'Resolve outstanding review prompts.':'Complete the final checks with your supervisor.'}</p>
      {followUp?.map((item,i)=><div key={i} className="border-l-2 border-primary/40 pl-3">
        <strong>{item.title}</strong><p>{item.detail}</p>
        <button type="button" disabled={disabled} className="min-h-11 text-left font-medium text-primary underline" onClick={()=>open(item.target)}>{item.target.label}</button>
      </div>)}
      <button type="button" className="min-h-11 text-left font-medium text-primary underline" onClick={()=>setFilter('assessment')}>Academic review · {issues.length} follow-up flags · {guide.remaining} unrated criteria</button>
      <FinalChecks checks={checks} setChecks={setChecks}/>
      <p>{plan.reviewed} of {plan.steps.length} sections reviewed. Inspect the exported pages before submission.</p>
      {download}
      <details><summary className="cursor-pointer py-3 font-medium">Unreviewed sections ({plan.remaining.length})</summary>
      {plan.remaining.map(step=><button key={step.section+'.'+step.component} type="button" disabled={disabled}
        className="block min-h-11 w-full border-b py-2 text-left text-primary" onClick={()=>open(step)}>{step.label} · {step.status}</button>)}</details>
    </div>}
    {(filter===categories[1] || filter===categories[2]) && rows.length>0 &&
      <details className="rounded-lg border px-3">
        <summary className="min-h-11 cursor-pointer py-3 font-medium">Compare each objective</summary>
        <ol className="divide-y">{rows.map(row=><li key={row.number} className="space-y-1 py-3">
          <strong>{row.number}. {row.objective || 'Missing objective'}</strong>
          <p>{row.question || 'Missing question'}</p>
          <p>Measures · {row.missingMeasure?'Check link':'Wording found'}<br/>Analysis · {row.missingAnalysis?'Check link':'Wording found'}</p>
          <p>Chapter 2 wording: {row.coverage}. {row.studies ? 'Distinct sources with located findings in notes: '+row.studies+'.' : 'No linked findings in notes. This does not mean evidence is missing from your chapter.'}</p>
        </li>)}</ol>
        <p className="pb-3 text-muted-foreground">Compare concepts directly. Similar terms can have different meanings.</p>
      </details>}
    {filter===categories[3] && <p>Use Sources → References manager to compare a publication with its DOI record. Read the original before relying on a claim.</p>}
    {filter===categories[6] && <p>Use Review manuscript corrections to preview formatting changes. Check page breaks, signatures and table layout in the final file.</p>}
    {subset.length===0 && filter!=='handoff' && filter!=='assessment' && <p>No further issues detected here. Check your original evidence and school requirements.</p>}
    <ol className="divide-y">{subset.map((item,i)=><li className="space-y-1 py-3" key={item.group+i}>
      <p className="text-xs font-medium text-muted-foreground">{item.priority} · {item.group}</p>
      <h4 className="font-semibold">{item.title}</h4>
      <p>{item.reason}</p>
      <p className="border-l-2 border-primary/50 pl-3">{item.action}</p>
      <button type="button" disabled={disabled} onClick={()=>action(item)} className="flex min-h-11 w-full items-center justify-between gap-2 text-left font-medium text-primary hover:underline disabled:opacity-60">
        <span>{item.editTitle?'Review project title':'Open '+item.target.label}</span><ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true"/>
      </button>
    </li>)}</ol>
    {filter==='First steps' && advice.length>3 && <p className="text-muted-foreground">Showing the first three prompts. Choose a review area for the full list.</p>}
  </div>;
}

export function ResearchReview(props:Props) {
  const [expanded,setExpanded]=useState(false);
  return <details className="min-w-0 rounded-xl border bg-card px-3 text-sm" onToggle={e=>{if(e.target===e.currentTarget)setExpanded(e.currentTarget.open)}}>
    <summary className="min-h-12 cursor-pointer py-3 font-semibold"><ClipboardCheck className="mr-1 inline h-4 w-4" aria-hidden="true"/>Research review</summary>
    {expanded && (props.pending ? <p className="pb-4">Save your edits and finish adding sources to update this review.</p> : <ReviewBody {...props}/>)}
  </details>;
}
