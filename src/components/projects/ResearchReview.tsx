import { restoreReview, submissionTasks } from '@/lib/submissionWorkspace';
import { SubmissionQueue } from './SubmissionQueue';
import { StudentChecks } from './StudentChecks';
import { finalChecks } from '@/lib/submissionReview';
import { useEffect } from 'react';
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
  revision: string;
  files: () => void;
  defence: () => void;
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

function ReviewBody({project, proposal, plan, open, editTitle, disabled, revision, files, defence}:Props) {
  const result = useMemo(()=>{
    try { return researchQuality(project,plan); }
    catch { return null; }
  },[project,plan]);
  const [filter,setFilter]=useState('handoff');
  const [initial]=useState(()=>restoreReview(revision,practiceGuide(project.type,plan,{})));
  const [ratings,setRatings]=useState<Ratings>(initial.ratings);
  const [checks,setChecks]=useState<number[]>(initial.checks);
  const [retained,retain]=useState(false);
  useEffect(()=>{
    if(!revision)return;
    try {sessionStorage.setItem(revision,JSON.stringify({ratings,checks}));retain(true);}
    catch {retain(false);}
  },[revision,ratings,checks]);
  const followUp=useMemo(()=>{
    try {return companion(project.chapters,plan,project.type==='report').actions;}
    catch {return null;}
  },[project.chapters,plan,project.type]);
  const guide=useMemo(()=>practiceGuide(project.type,plan,ratings),[project.type,plan,ratings]);
  const hasSource=!!proposal?.chapters?.chapter1;
  const issues=useMemo(()=>{
    try{return submissionIssues(plan,project.title,proposal);}
    catch{return null;}
  },[plan,project.title,proposal]);
  if(!issues) return <p role="alert">Source review unavailable. Check citations and the bibliography manually.</p>;
  if(!result) return <p role="alert">This draft could not be checked. Review the sections manually and keep a copy before editing.</p>;
  const {advice,topic,rows,target,blockers}=result;
  const tasks=submissionTasks(plan,advice,followUp||[],issues,guide);
  const empty = plan.steps.filter(step => !step.text);
  const placeholders = plan.steps.filter(step => step.status === 'Check placeholder');
  const unfinished = empty[0] || placeholders[0];
  const fix=tasks.filter(t=>t.fix).length;
  const download=(
      <button type="button" className="min-h-11 rounded-md bg-primary px-3 text-primary-foreground" onClick={()=>{
        const followUps=followUp?.map(item=>'[ ] '+item.target.label+' | '+item.title).join('\n') ?? 'Automatic checks unavailable. Review manually.';
        const url=URL.createObjectURL(new Blob([reviewChecklist(advice,plan),'\n\nResearch companion\n',followUps,'\n\n',reviewRecord(guide,issues,checks)],{type:'text/plain;charset=utf-8'}));
        const link=document.createElement('a');
        link.href=url; link.download='research-review-checklist.txt'; link.click();
        window.setTimeout(()=>URL.revokeObjectURL(url),60000);
      }}>Download checklist</button>
  );
  const subset=advice.filter(a=>a.group===filter);
  const action=(a:Advice)=>a.editTitle?editTitle():open(a.target);
  return <div className="min-w-0 space-y-3 pb-4 leading-6 [overflow-wrap:anywhere]">
    <div role="status" className="space-y-1 border-l-2 border-primary bg-muted/40 px-3 py-2">
      <p className="font-semibold">{unfinished ? 'Incomplete content' : 'Draft content'} · {plan.steps.length - empty.length} of {plan.steps.length} sections filled</p>
      {unfinished && <p>{empty.length} empty · {placeholders.length} with placeholders</p>}
      <p>Formatting blockers: <strong>{blockers}</strong>. Formatting checks do not establish submission readiness.</p>
      {unfinished && <button type="button" disabled={disabled} onClick={() => open(unfinished)}
        className="min-h-11 text-left font-medium text-primary underline underline-offset-4 disabled:opacity-60">
        {empty.length ? 'Fill' : 'Check'} {unfinished.label}
      </button>}
    </div>
    <div className="grid grid-cols-2 gap-3 border-y py-3" aria-label="Submission progress">
      <div><strong className="block text-lg">{fix} to fix</strong>{tasks.length-fix} to review</div>
      <div><strong className="block text-lg">{plan.reviewed}/{plan.steps.length}</strong>Sections reviewed</div>
      <div><strong className="block text-lg">{guide.assessed ? guide.earned+'/'+guide.assessed : 'Not rated'}</strong>Self-rated marks · {guide.total-guide.assessed} pending</div>
      <div><strong className="block text-lg">{checks.length}/{finalChecks.length}</strong>File checks</div>
    </div>
    <div className="flex flex-wrap gap-2">
      {Object.entries({handoff:'Corrections',assessment:'Marking guide',files:'Files & defence'}).map(([key,label])=>
        <button type="button" key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)}
          className="min-h-11 rounded-md border px-3 font-medium aria-pressed:bg-primary aria-pressed:text-primary-foreground">{label}</button>)}
    </div>
    <p className="text-muted-foreground">{retained?'Ratings and file checks stay in this tab for this saved revision.':'Download the checklist before closing this review.'} Confirm the evidence with your supervisor.</p>
    {!['assessment','files'].includes(filter) && <label className="block text-sm font-medium">Review area
      <select value={filter} onChange={e=>setFilter(e.target.value)} className="mt-1 min-h-11 w-full min-w-0 max-w-full truncate rounded-md border bg-background px-2 text-base sm:text-sm">
        <option value="handoff">All corrections</option>
        {categories.map(group=><option key={group} value={group}>{group} ({advice.filter(a=>a.group===group).length})</option>)}
      </select>
    </label>}
    {filter==='assessment' && <><Assessment guide={guide} ratings={ratings} setRatings={setRatings} issues={issues}
      open={open} disabled={disabled} proposal={hasSource} report={project.type==='report'} refs={plan.audit.matchedCount}/>{download}</>}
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
    {filter==='files' && <div className="space-y-3">
      <p role="status">{guide.remaining} unrated criteria. Downloads are draft copies, not submission approval.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={disabled} className="min-h-11 rounded-md border px-3 font-medium text-primary" onClick={files}>Word and PDF downloads</button>
        <button type="button" disabled={disabled} className="min-h-11 rounded-md border px-3 font-medium text-primary" onClick={defence}>Prepare defence slides</button>
      </div>
      <FinalChecks checks={checks} setChecks={setChecks}/>
      {download}
    </div>}
    {filter==='handoff' && <div className="space-y-3">
      <p role="status">{blockers?'Review formatting before exporting.':!followUp?'Automatic checks unavailable. Review manually.':fix?'Start with the flagged fixes.':plan.remaining.length?'Review the remaining sections.':tasks.length?'Compare the flagged passages with your evidence.':guide.remaining?'Complete the marking guide.':'Confirm the final files with your supervisor.'}</p>
      <SubmissionQueue tasks={tasks} disabled={disabled} go={item=>item.editTitle?editTitle():open(item.target)}/>
      <details><summary className="cursor-pointer py-3 font-medium">Section and citation audit</summary>
        <StudentChecks plan={plan} open={open} disabled={disabled}/>
      </details>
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
    {subset.length===0 && filter!=='files' && filter!=='handoff' && filter!=='assessment' && <p>No further issues detected here. Check your original evidence and school requirements.</p>}
    <ol className="divide-y">{subset.map((item,i)=><li className="space-y-1 py-3" key={item.group+i}>
      <p className="text-xs font-medium text-muted-foreground">{item.priority} · {item.group}</p>
      <h4 className="font-semibold">{item.title}</h4>
      <p>{item.reason}</p>
      <p className="border-l-2 border-primary/50 pl-3">{item.action}</p>
      <button type="button" disabled={disabled} onClick={()=>action(item)} className="flex min-h-11 w-full items-center justify-between gap-2 text-left font-medium text-primary hover:underline disabled:opacity-60">
        <span>{item.editTitle?'Review project title':'Open '+item.target.label}</span><ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true"/>
      </button>
    </li>)}</ol>
  </div>;
}

export function ResearchReview(props:Props) {
  const [expanded,setExpanded]=useState(false);
  return <details data-submission-review className="min-w-0 scroll-mt-24 rounded-lg border bg-card px-3 text-sm" onToggle={e=>{if(e.target===e.currentTarget)setExpanded(e.currentTarget.open)}}>
    <summary className="min-h-12 cursor-pointer py-3 font-semibold"><ClipboardCheck className="mr-1 inline h-4 w-4" aria-hidden="true"/>Prepare for submission</summary>
    {expanded && (props.pending ? <p className="pb-4">Save your edits and finish adding sources to update this review.</p> : <ReviewBody key={props.revision} {...props}/>)}
  </details>;
}
