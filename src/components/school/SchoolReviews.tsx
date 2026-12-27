import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, CheckCheck, ChevronRight, Download, Search, UserPlus } from 'lucide-react';
import { clearPreparedDownloads, triggerBrowserDownload } from '@/lib/download';
import { progress, progressCsv, workload } from '@/lib/schoolProgress';
import { Button } from '@/components/ui/button';
import {
  type Deadline, type RegisterRow, type SchoolWorkspace, schoolReview, notificationNames, useReviewAlerts
} from '@/lib/manuscriptReview';

const field='block w-full min-h-11 rounded-md border border-input bg-background px-3 text-sm';
const date=(day:string)=>new Date(day+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Africa/Kampala'});
const time=(stamp:string)=>new Date(stamp).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Kampala'});
const problem=(e:unknown)=>e instanceof Error?e.message:'Refresh and try again.';

export function Due({due,version}:{due?:Deadline;version:number}){
  if(!due) return null;
  const status=version>=due.target ? due.late?'Submitted late':'On time' : due.overdue?'Overdue':'Due';
  return <p className={'flex items-center gap-1.5 text-sm '+(due.overdue||due.late?'font-medium text-amber-800 dark:text-amber-300':'text-muted-foreground')}>
    <CalendarDays size={15} className="shrink-0"/>{status} · V{due.target} · {date(due.deadline)} EAT
  </p>;
}

export function ReviewUpdates({userId}:{userId?:string}){
  const alerts=useReviewAlerts(userId);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const items=alerts.data??[];
  const clear=async(ids:string[])=>{
    setBusy(true);setError('');
    try {await schoolReview('seen',{ids});await alerts.refetch()}
    catch(e){setError(problem(e))}
    finally {setBusy(false)}
  };
  if(alerts.error) return <p role="alert">Updates unavailable. <Button variant="outline" onClick={()=>void alerts.refetch()}>Retry</Button></p>;
  if(!items.length)return error?<p role="alert">{error}</p>:null;
  return <section aria-label="Unread updates" className="space-y-1 border-y py-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold">Unread updates ({items.length}{items.length===50?'+':''})</h2>
      <Button variant="ghost" disabled={busy} onClick={()=>void clear(items.map(i=>i.id))}><CheckCheck/>Mark listed as read</Button>
    </div>
    {error && <p role="alert">{error}</p>}
    <ul className="max-h-60 divide-y overflow-auto">{items.map(i=><li key={i.id}>
      <Link className="flex items-center gap-3 py-3 hover:bg-muted" onClick={()=>void clear([i.id])}
        to={'/manuscript-review/'+i.project+'?assignment='+i.assignment+(i.thread?'&thread='+i.thread:'')}>
        <span className="grow text-sm"><strong>{notificationNames[i.kind]}</strong> · {i.partner}
          <span className="block text-xs text-muted-foreground">{time(i.created)} EAT</span>
        </span><ChevronRight size={16}/>
      </Link>
    </li>)}</ul>
  </section>;
}

export function RequestSupervisor({project,requested,refresh}:{project:string;requested:boolean;refresh:()=>void}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const send=async()=>{
    setError('');setBusy(true);
    try{await schoolReview(requested?'withdraw':'request',{project});refresh()}
    catch(e){setError(problem(e))}
    finally{setBusy(false)}
  };
  return <section className="space-y-3 border-y py-5">
    <h2 className="font-semibold">{requested?'Awaiting supervisor assignment':'Request a supervisor'}</h2>
    <p className="max-w-2xl text-sm">{requested?'Your school has the project title. No manuscript has been submitted.':
      'Share your name, registration and project title with your school coordinator. Your draft is not submitted. You choose when to send the text.'}</p>
    <Button variant={requested?'outline':'default'} disabled={busy} onClick={()=>void send()}>{!requested && <UserPlus/>}
      {busy?'Updating...':requested?'Withdraw request':'Request supervisor'}</Button>
    {error && <p role="alert">{error}</p>}
  </section>;
}

function ProgressDownload({rows,today}:{rows:RegisterRow[];today:string}){
  useEffect(()=>()=>clearPreparedDownloads(),[]);
  return <Button variant="outline" disabled={!rows.length} onClick={()=>{
    const url=URL.createObjectURL(new Blob([progressCsv(rows)],{type:'text/csv;charset=utf-8'}));
    triggerBrowserDownload(url,'school-progress-'+today+'.csv');
    window.setTimeout(()=>URL.revokeObjectURL(url),60000);
  }}><Download/>Export CSV ({rows.length})</Button>;
}

export function Register({school,refresh}:{school:SchoolWorkspace;refresh:()=>void}){
  const [search,setSearch]=useState('');
  const [filter,setFilter]=useState('All projects');
  const [teacher,setTeacher]=useState('');
  const [cohort,setCohort]=useState('');
  const [selected,select]=useState('');
  const [confirmation,confirm]=useState('');
  const rows=school.register;
  const loads=workload(school);
  const cohorts=[...new Set(rows.map(r=>r.cohort).filter((c):c is string=>!!c))].sort();
  const filters=['All projects','Overdue','Submitted late',...new Set(rows.map(progress))];
  const shown=rows.filter(r=>(!teacher||teacher===r.teacher) && (!cohort||cohort===r.cohort) &&
    (!filters.includes(filter)||filter==='All projects'||filter===progress(r)||(filter==='Overdue'&&r.overdue)||(filter==='Submitted late'&&r.late)) &&
    [r.title,r.student,r.registration,r.cohort,r.supervisor].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const reset=()=>{setTeacher('');setCohort('');setSearch('');setFilter('All projects');select('')};
  return <section className="space-y-5" aria-label="School review register">
    <dl className="grid grid-cols-2 gap-y-4 border-y py-4 sm:grid-cols-4">
      {Object.entries({'Requested projects':rows.length,Unassigned:rows.filter(r=>!r.id).length,
        Overdue:rows.filter(r=>r.id&&r.overdue).length,'Open corrections':rows.reduce((n,r)=>n+(r.outstanding??0),0)})
        .map(([label,value])=><div key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd className="text-2xl font-semibold">{value}</dd></div>)}
    </dl>
    {!!loads.length && <section className="space-y-2">
      <h2 className="font-semibold">Supervisor workload</h2>
      <ul className="max-h-72 divide-y overflow-auto">
        {loads.map(t=><li key={t.id}>
          <button type="button" aria-pressed={teacher===t.id} className="grid w-full gap-2 rounded-md p-3 text-left text-sm hover:bg-muted aria-pressed:bg-secondary sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]"
            onClick={()=>{reset();setTeacher(teacher===t.id?'':t.id)}}>
            <strong>{t.name}</strong>
            <span className="flex flex-wrap gap-x-4 gap-y-1">
              <span>{t.projects} assigned</span><span>{t.waiting} awaiting first copy</span>
              <span className={t.overdue?'font-semibold text-amber-800 dark:text-amber-300':''}>{t.overdue} overdue</span>
              <span>{t.open?t.ready+' of '+t.open+' open corrections ready':'No open corrections'}</span>
            </span>
          </button>
        </li>)}
      </ul>
    </section>}
    <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
      <h2 className="font-semibold">Student progress · {shown.length} of {rows.length} projects</h2>
      <ProgressDownload rows={shown} today={school.today}/>
    </div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className="relative min-w-0"><Search className="absolute left-3 top-3 text-muted-foreground" size={18}/>
        <input className={field+' pl-10'} type="search" aria-label="Search school register" placeholder="Student, registration or project" value={search} onChange={e=>setSearch(e.target.value)}/></label>
      <select className={field+' min-w-0'} aria-label="Filter by progress" value={filters.includes(filter)?filter:filters[0]} onChange={e=>setFilter(e.target.value)}>
        {filters.map(f=><option key={f}>{f}</option>)}
      </select>
      <select className={field+' min-w-0'} aria-label="Filter by cohort" value={cohort} onChange={e=>setCohort(e.target.value)}>
        <option value="">All cohorts</option>
        {cohorts.map(c=><option key={c}>{c}</option>)}
      </select>
      <select className={field+' min-w-0'} aria-label="Filter by supervisor" value={teacher} onChange={e=>setTeacher(e.target.value)}>
        <option value="">All supervisors</option>
        {loads.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
    </div>
    {(search||teacher||cohort||filter!=='All projects') && <Button size="sm" variant="outline" onClick={reset}>Clear filters</Button>}
    {confirmation && <p className="text-sm font-medium text-primary" role="status">{confirmation}</p>}
    {!school.teachers.length && <p className="text-sm">No verified supervisors in this school. A teacher membership is required to assign a reviewer.</p>}
    {!shown.length && <p>{rows.length?'No projects match this search.':'No students have requested supervision yet.'}</p>}
    <ul className="divide-y">{shown.map(r=><li key={r.project} className="py-5">
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_16rem_7rem]">
        <div className="space-y-1">
          <h3 className="font-semibold">{r.student} · {r.registration}</h3>
          <p className="text-sm text-muted-foreground">{r.cohort && r.cohort+' · '}{r.kind} · Requested {time(r.requested)} EAT</p>
          <p className="text-sm">{r.title}</p>
          {r.id && <p className="text-sm">Supervisor: {r.supervisor}</p>}
        </div>
        <div className="space-y-1 text-sm">
          <p className="font-semibold">{progress(r)}</p>
          {r.id && <Due due={r} version={r.version}/>}
          {r.sent && <p>V{r.version} · {time(r.sent)} EAT</p>}
          {!!r.total && <p>{r.total-r.outstanding}/{r.total} resolved · {r.ready} ready to check</p>}
        </div>
        <Button variant={r.id?'outline':'default'} aria-expanded={selected===r.project}
          onClick={()=>{select(selected===r.project?'':r.project);confirm('')}}>{selected===r.project?'Cancel':r.id?'Manage':'Assign'}</Button>
      </div>
      {selected===r.project && <AssignmentForm key={r.id+':'+r.revision+':'+r.version} row={r} school={school}
        done={msg=>{select('');confirm(msg);refresh()}}/>}
    </li>)}</ul>
  </section>;
}

function AssignmentForm({row:r,school,done}:{row:RegisterRow;school:SchoolWorkspace;done:(msg:string)=>void}){
  const [action,change]=useState<'deadline'|'replace'|'close'|'assign'>(r.id?'deadline':'assign');
  const [supervisor,select]=useState('');
  const [deadline,setDate]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function save(){
    setError('');setBusy(true);
    try{
      await schoolReview(action,{project:r.project,requested:r.requested,supervisor:supervisor||null,
        deadline:action==='close'?null:deadline,id:r.id,revision:r.revision,version:r.version});
      done(({assign:'Supervisor assigned',replace:'Supervisor changed',close:'Review closed',deadline:'Deadline updated'})[action]+' · '+r.student);
    } catch(e){setError(problem(e))}
    finally {setBusy(false)}
  }
  const needsTeacher=action==='assign'||action==='replace';
  return <form className="mt-4 space-y-3 border-l-2 border-primary pl-4 text-sm" onSubmit={e=>{e.preventDefault();void save()}}>
    <div className="grid gap-3 md:grid-cols-3">
      {r.id && <label>Action<select className={field} value={action} onChange={e=>change(e.target.value as typeof action)}>
        <option value="deadline">Set deadline for V{r.version+1}</option><option value="replace">Change supervisor</option><option value="close">End assignment</option>
      </select></label>}
      {needsTeacher && <label>Supervisor<select required className={field} value={supervisor} onChange={e=>select(e.target.value)}>
        <option value="">Select supervisor</option>
        {workload(school).filter(t=>t.id!==r.teacher).map(t=><option key={t.id} value={t.id}>{t.name} · {t.projects} assigned</option>)}
      </select></label>}
      {action!=='close' && <label className="min-w-0">Due by end of day (EAT)<input type="date" required min={school.today} value={deadline} className={field+' min-w-0'} onChange={e=>setDate(e.target.value)}/></label>}
    </div>
    {(action==='replace'||action==='close') && <p>The supervisor loses access. The student keeps earlier copies and comments.{action==='replace'?' The new supervisor receives no previous work.':''}</p>}
    {error && <p role="alert" className="text-destructive">{error}</p>}
    <Button type="submit" disabled={busy || (needsTeacher&&!supervisor) || (action!=='close'&&!deadline)}>
      {busy?'Saving...':({assign:'Confirm assignment',replace:'Confirm change',deadline:'Save deadline',close:'Confirm end of review'})[action]}
    </Button>
  </form>;
}
