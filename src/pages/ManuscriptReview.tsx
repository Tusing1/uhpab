import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ChevronRight, FileText, MessageSquarePlus, PencilLine, RefreshCw, Send } from 'lucide-react';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { WorkspacePage } from '@/components/workspace/WorkspacePage';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useProjects } from '@/contexts/ProjectContext';
import { manuscriptSections } from '@/lib/researchWorkspace/manuscriptSections';
import { Due, Register, RequestSupervisor, ReviewUpdates } from '@/components/school/SchoolReviews';
import { reviewQueue } from '@/lib/schoolProgress';
import { schoolReview, type SchoolWorkspace, type Deadline } from '@/lib/manuscriptReview';
import { anchorIndex, requestReview, reviewPath, threadsFor, type Action, type Assignment, type Preview, type Review } from '@/lib/manuscriptReview';

const options = { retry:false, gcTime:0, refetchOnWindowFocus:false, refetchOnReconnect:false };
const date = (s:string) => new Date(s).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'});
const field = 'min-h-11 max-w-full rounded-md border border-input bg-background px-3 py-2 text-sm';
const labels = { comment:'Open',reply:'Reply',addressed:'Ready to check',resolve:'Resolved',reopen:'Reopened' };
const notice = 'rounded-md border-l-4 border-primary bg-muted px-4 py-3 text-sm';
const timeStyle = 'text-xs text-muted-foreground';
function threadLabel(t:ReturnType<typeof threadsFor>[number]) {
  const last = [...t.history].reverse().find(n=>n.action!=='reply') ?? t.root;
  return labels[t.status]+' · V'+last.version;
}

export default function ManuscriptReview() {
  const {user} = useAuth();
  const {projects,isLoading:loadingProjects} = useProjects();
  const {projectId} = useParams();
  const [params] = useSearchParams();
  const inbox = useQuery({ ...options, queryKey:['review-list',user?.id], queryFn:()=>requestReview<Assignment[]>('list') });
  const workspace = useQuery({...options,queryKey:['school-reviews',user?.id],queryFn:()=>schoolReview<SchoolWorkspace>('workspace')});
  const refresh=()=>{void inbox.refetch();void workspace.refetch()};
  const school=workspace.isError?undefined:workspace.data;
  const manager=school?.role==='admin'||school?.role==='owner';
  const items = inbox.data ?? [];
  const pending = school?.role==='student' ? projects.filter(p=>school.requested.includes(p.id) && !items.some(a=>a.project===p.id&&!a.closed)) : [];
  const ownProject = projects.find(p=>p.id===projectId && p.schoolId && p.schoolId===user?.schoolId);
  const requestPage = !!projectId && !params.has('assignment') && school?.role==='student';
  const selected = projectId && items.find(a=>a.project===projectId && (!params.has('assignment') || a.id===params.get('assignment')));
  return <DashboardLayout>
    <WorkspacePage className="space-y-5 pb-8 [overflow-wrap:anywhere]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{manager?'School review register':'Supervisor review'}</h1>
        {!projectId && <Link className="text-sm font-semibold text-primary underline sm:ml-auto" to="/school-access">School access</Link>}
        {projectId ? <Button asChild variant="outline"><Link to="/manuscript-review"><ArrowLeft/>Review inbox</Link></Button>
          : <Button variant="outline" disabled={inbox.isFetching||workspace.isFetching} onClick={refresh}><RefreshCw/>Refresh</Button>}
      </header>
      {!projectId && <ReviewUpdates userId={user?.id}/>}
      {workspace.isError && <p role="alert">{workspace.error.message} <Button onClick={refresh} variant="outline">Retry</Button></p>}
      {!projectId && manager && school && <Register key={user?.id} school={school} refresh={refresh}/>}
      {requestPage && !inbox.isError && !inbox.isPending && (!selected||selected.closed) &&
        (ownProject ? <div className="space-y-3">
          <h2 className="font-semibold">{ownProject.title}</h2>
          <RequestSupervisor key={projectId} project={projectId} requested={school.requested.includes(projectId)} refresh={refresh}/>
        </div> : <p role="status">{loadingProjects?'Checking project...':'This project is not linked to your current school.'}</p>)}
      {!projectId && school?.role==='student' && <Link className="inline-block text-sm font-semibold text-primary underline" to="/projects">Choose a project to request supervision</Link>}
      {!projectId && !!pending.length && <section className="space-y-2">
        <h2 className="font-semibold">Awaiting supervisor assignment ({pending.length})</h2>
        {pending.map(p=><Link key={p.id} to={'/manuscript-review/'+p.id} className="flex items-center justify-between gap-3 border-b py-3 text-sm text-primary">{p.title}<ChevronRight className="shrink-0"/></Link>)}
      </section>}
      {inbox.isPending ? <p role="status">Loading reviews...</p> : inbox.isError ?
        <p role="alert">{inbox.error.message} <Button variant="outline" onClick={()=>void inbox.refetch()}>Try again</Button></p>
        : selected ? <ReadingRoom key={selected.id+params.get('thread')} assignment={selected} thread={params.get('thread')}
          due={school?.deadlines.find(d=>d.id===selected.id)} onRefresh={refresh}/>
        : ((manager||pending.length>0) && !projectId && !items.length) || (!projectId && workspace.isPending) || requestPage ? null
        : projectId || !items.length ? <div className={notice}>
          {projectId ? 'No review is available for this project. Ask your coordinator to check the supervisor assignment.'
            : 'No reviews yet. Students need a supervisor assigned to their project. Supervisors see a manuscript here after the student sends it.'}
          <Link className="mt-3 block font-medium text-primary underline" to="/projects">My research</Link>
        </div> : <ReviewInbox items={items} deadlines={school?.deadlines??[]}/>}
    </WorkspacePage>
  </DashboardLayout>;
}

export function ReviewInbox({items,deadlines}:{items:Assignment[];deadlines:Deadline[]}) {
  const [search,setSearch]=useState('');
  const [view,setView]=useState('all');
  const active=[...reviewQueue(items,deadlines,'supervisor'),...reviewQueue(items,deadlines,'student')];
  const matches=(a:Assignment)=>[a.title,a.partner].join(' ').toLowerCase().includes(search.trim().toLowerCase());
  const visible=active.filter(({assignment:a,due})=>matches(a) && (view==='all'||(view==='open'?a.open>0:due?.overdue)));
  const archived=items.filter(a=>a.closed && matches(a));
  return <section className="space-y-4" aria-label="Review progress">
    <div className="flex flex-wrap items-center gap-3">
      <h2 className="mr-auto font-semibold">{active.some(i=>i.assignment.role==='supervisor')?'Assigned submissions':'My submissions'}</h2>
      <input type="search" placeholder="Project or name" aria-label="Search reviews" value={search} onChange={e=>setSearch(e.target.value)} className={field+' min-w-0'}/>
      {!!active.length && <select className={field} aria-label="Filter active reviews" value={view} onChange={e=>setView(e.target.value)}>
        <option value="all">Active ({active.length})</option>
        <option value="overdue">Overdue ({active.filter(i=>i.due?.overdue).length})</option>
        <option value="open">Open corrections ({active.filter(i=>i.assignment.open>0).length})</option>
      </select>}
    </div>
    {visible.length===0 && <p role="status" className="text-sm text-muted-foreground">{active.length?'No active reviews match.':'No active submissions.'}</p>}
    <ul className="divide-y">{visible.map(({assignment:a,due,next})=><li key={a.id}>
      <Link to={reviewPath(a)} className="flex items-center gap-3 py-5 hover:bg-muted">
        <FileText className="shrink-0 text-primary"/>
        <div className="min-w-0 grow space-y-1">
          <p className={timeStyle}>{a.role==='student'?'Supervisor':'Student'}: {a.partner}</p>
          <p className="font-semibold">{a.title}</p>
          <Due due={due} version={a.version}/>
          <p className="text-sm">{a.version?'V'+a.version+' · '+a.open+' unresolved':'Not submitted'}
            {a.sent && ' · '+date(a.sent)}</p>
          <p className="text-sm font-medium text-primary">{next}</p>
        </div><ChevronRight className="shrink-0"/>
      </Link>
    </li>)}</ul>
    {!!archived.length && <section className="border-t pt-4">
      <h2 className="font-semibold">Archive ({archived.length})</h2>
      <ul className="divide-y">{archived.map(a=><li key={a.id}>
        <Link className="flex items-center gap-3 py-4 text-sm hover:bg-muted" to={reviewPath(a)}>
          <span className="min-w-0 grow"><strong className="block">{a.title}</strong>
            {a.partner} · Archived{a.version?' · Version '+a.version:''}{a.sent && ' · '+date(a.sent)}
          </span><ChevronRight size={18}/>
        </Link>
      </li>)}</ul>
    </section>}
  </section>;
}

export function ReadingRoom({assignment:a,thread,due,onRefresh}:{assignment:Assignment;thread:string|null;due?:Deadline;onRefresh?:()=>void}) {
  const student = a.role==='student';
  const [version,choose] = useState<number>();
  const [section,select] = useState('');
  const [focus,setFocus] = useState(thread);
  const [paragraph,pick] = useState<number>();
  const [preview,setPreview] = useState<Preview>();
  const [message,write] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [result,setResult] = useState('');
  const query = useQuery({...options,queryKey:['review',a.id,a.role,version],
    queryFn:()=>requestReview<Review>('read',a.id,version ? {version} : {})});
  const data = query.data;
  const threads = useMemo(()=>data ? threadsFor(data) : [],[data]);
  if (!data || query.error) return <div role="status">{query.error ? <>{query.error.message} <Button variant="outline" onClick={()=>void query.refetch()}>Try again</Button></> : 'Opening manuscript...'}</div>;
  const latest = data.latest;
  const current = data.copies.find(c=>c.version===data.version);
  const older = data.version!==latest;
  const locked = older || a.closed;
  const active = threads.find(t=>t.root.id===focus);
  const body = preview?.body ?? data.body;
  const kind = preview?.kind ?? current?.kind ?? 'report';
  const structure = manuscriptSections(kind);
  const names = new Map(structure.map(s=>[s.id,s.title]));
  const keys = Object.keys(body).sort((x,y)=>structure.findIndex(s=>s.id===x)-structure.findIndex(s=>s.id===y));
  const label = (k:string)=>names.get(k) ?? k.split('.').pop()!.replace(/([A-Z])/g,' $1').replace(/^./,c=>c.toUpperCase());
  const selected = section in body ? section : active && active.root.section in body ? active.root.section : keys[0];
  const lines = body[selected] ?? [];
  const ready = !busy && !query.isFetching;
  const reset = () => {setFocus(null);pick(undefined);write('');setError('');setResult('')};
  const discard = () => !message.trim() || window.confirm('Discard this unsent note?');
  const go = (id:string) => {
    if (!discard()) return;
    reset();setFocus(id);
    const t = threads.find(t=>t.root.id===id)!;
    select(t.root.section);
    requestAnimationFrame(()=>document.getElementById('discussion')?.focus());
  };
  async function perform(action:Action|'preview'|'submit') {
    if(!ready || locked || !data)return;
    setBusy(true);setError('');setResult('');
    try {
      if(action==='preview') {
        const copy = await requestReview<Preview>('preview',a.id);
        reset();setPreview(copy);return;
      }
      const input = {version:data.version,activity:data.activity,message,
        ...(action==='submit'?{saved:preview!.saved}:action==='comment'?{
          section:selected,paragraph:paragraph!,excerpt:Array.from(lines[paragraph!]).slice(0,500).join('')
        }:{parent:active!.root.id})};
      await requestReview(action,a.id,input);
      write('');pick(undefined);setPreview(undefined);
      if(action==='submit') setFocus(null);
      setResult(action==='submit'?'Version '+(latest+1)+' sent to '+a.partner+'.':action==='comment'?'Correction requested.':'Discussion updated.');
      await query.refetch();
    } catch(e) {setError(e instanceof Error ? e.message : 'Could not confirm your request. Refresh before retrying.')}
    finally {setBusy(false)}
  }
  const note = (title:string) => <label className="block text-sm font-medium">{title}
    <textarea maxLength={1500} rows={3} className={field+' mt-1 block w-full font-normal'} disabled={!ready} value={message} onChange={e=>write(e.target.value)}/>
  </label>;
  const button = (title:string,action:Action|'submit',optional=false) =>
    <Button disabled={!ready || (!optional && !message.trim())} variant={action==='reply'?'outline':'default'} onClick={()=>void perform(action)}>
      {action==='submit' && <Send/>}{title}
    </Button>;
  const open = threads.filter(t=>t.status!=='resolve').length;
  return <div className="space-y-4">
    <div className="space-y-2 border-b pb-4">
      <p className="text-sm text-muted-foreground">{student?'Supervisor':'Student'}: {a.partner} · {a.closed?'Archived':current?open+' unresolved':'Not submitted'}</p>
      <h2 className="text-lg font-semibold">{preview?.title ?? current?.title ?? a.title}</h2>
      {!a.closed && <Due due={due} version={data.latest}/>}
      <div className="flex flex-wrap items-center gap-2">
        {student && <Button variant="outline" asChild><Link to={'/projects/'+a.project}>Open project</Link></Button>}
        {current && !preview && <select aria-label="Submitted version" disabled={!ready} className={field} value={data.version}
          onChange={e=>{if(discard()){reset();choose(+e.target.value===latest?undefined:+e.target.value)}}}>
          {data.copies.map(c=><option key={c.version} value={c.version}>Version {c.version} · {date(c.sent)}</option>)}
        </select>}
        {student && !locked && !preview && <Button disabled={!ready} onClick={()=>{if(discard())void perform('preview')}}>Preview saved draft</Button>}
        {!preview && <Button variant="outline" disabled={!ready} onClick={()=>{setError('');setResult('');onRefresh?.();void query.refetch()}}><RefreshCw/>Refresh</Button>}
      </div>
      {!preview && current?.summary && <p className="text-sm"><strong>Student note: </strong>{current.summary}</p>}
    </div>
    {busy && <p role="status">Working...</p>}
    {error && <div role="alert" className="text-sm text-destructive">{error}</div>}
    {result && <p role="status" className={notice}>{result}</p>}
    {locked && <p className={notice}>{a.closed?'This assignment has ended. Your submitted copies and feedback are read-only.':'Earlier submission. Select the latest version to continue the discussion.'}</p>}
    {!current && !preview && <p className={notice}>Your draft is private. Preview your saved text before sending it for review.</p>}
    {preview && <div className="space-y-3 border-b pb-4">
      <p className={notice}>Saved {date(preview.saved)}. Check the {keys.length} sections below for private information. Only this text, title and note go to {a.partner}. Submitted copies stay in review history. Later edits remain private until you resubmit.</p>
      {keys.length>0 && note(latest?'What did you change?':'Note to supervisor (optional)')}
      <div className="flex flex-wrap gap-2">{!!keys.length && button(latest?'Send revised version':'Send for review','submit',!latest)}
        <Button variant="outline" disabled={!ready} onClick={()=>{if(discard()){reset();setPreview(undefined)}}}>Cancel preview</Button></div>
      {!keys.length && <p>No saved manuscript text to send.</p>}
    </div>}
    {(current || preview) && <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <section className="min-w-0 space-y-3" aria-label="Manuscript text">
        <label className="block text-sm font-medium">{preview?'Preview':'Submitted text'} · {keys.length} sections
          <select className={field+' mt-1 block w-full'} value={selected??''} disabled={!ready} onChange={e=>{
            if(!preview){if(!discard())return;reset()}select(e.target.value);
          }}>{keys.map(k=><option key={k} value={k}>{label(k)}</option>)}</select>
        </label>
        <p className={timeStyle}>Text only. Separate response records, uploaded files, charts and page layout are not included.</p>
        <div className="max-h-[60vh] space-y-3 overflow-auto rounded-md border bg-card p-3 sm:p-5" key={selected+data.version+!!preview} tabIndex={0}>
          {lines.map((text,i)=>{
            const notes = preview ? [] : threads.filter(t=>t.root.section===selected && anchorIndex(data,t.root)===i);
            const marked = !preview && (paragraph===i || notes.some(t=>t.root.id===focus));
            return <article key={i} className={'space-y-1 border-l-2 pl-3 '+(marked?'border-primary bg-muted':'border-transparent')}>
              <p className="font-serif text-base leading-7">{text}</p>
              <div className="flex flex-wrap items-center gap-2">
                {notes.map(t=><button key={t.root.id} className="min-h-10 text-sm font-medium text-primary underline" disabled={!ready} onClick={()=>go(t.root.id)}>{threadLabel(t)}</button>)}
                {!student && !locked && <Button size="sm" variant="ghost" disabled={!ready} onClick={()=>{
                  if(!discard())return;reset();pick(i);requestAnimationFrame(()=>document.getElementById('discussion')?.focus());
                }}><MessageSquarePlus/>Comment on paragraph {i+1}</Button>}
              </div>
            </article>;
          })}
        </div>
      </section>
      {!preview && <aside className="min-w-0 space-y-4" aria-label="Corrections">
        <div id="discussion" tabIndex={-1} className="scroll-mt-24 space-y-3">
          {paragraph!==undefined && !student && !locked && <>
            <blockquote className={notice}>{lines[paragraph]}</blockquote>
            {note('What needs correcting?')}{button('Send comment','comment')}
          </>}
          {active && <>
            <h3 className="font-semibold">{label(active.root.section)}</h3>
            <p className={timeStyle}>Original: V{active.root.version}, paragraph {active.root.paragraph+1} · {threadLabel(active)}</p>
            <blockquote className={notice}>{active.root.quote}</blockquote>
            {anchorIndex(data,active.root)<0 && <p className="text-sm">Original passage changed or not uniquely located. Compare with the submitted section.</p>}
            {[active.root,...active.history].map(n=><div key={n.id} className="border-b pb-2 text-sm">
              <p className={timeStyle}>{n.actor===a.role?'You':a.partner} · V{n.version} · {date(n.created)} {n.action!=='comment' && ' · '+labels[n.action]}</p>
              <p className="whitespace-pre-wrap">{n.message}</p>
            </div>)}
            {!locked && active.status!=='resolve' && student && <Button asChild variant="outline"><Link to={'/projects/'+a.project+'/edit?'+new URLSearchParams({
              section:active.root.section.split('.')[0],component:active.root.section.split('.')[1],assignment:a.id,correction:active.root.id
            })}><PencilLine/>Correct this section</Link></Button>}
            {!locked && (active.status!=='resolve'||!student) && <>
              {note(active.status==='resolve'?'Reason for reopening':student?'Reply or explain your correction':'Feedback (optional when resolving)')}
              <div className="flex flex-wrap gap-2">{active.status==='resolve'?button('Reopen','reopen'):<>
                {button('Reply','reply')}
                {!student ? button('Resolve','resolve',true) : active.status!=='addressed' && latest>active.root.version &&
                  !active.history.some(n=>n.action==='reopen' && n.version===latest) && button('Ready to check','addressed')}
              </>}</div>
            </>}
          </>}
        </div>
        <h3 className="font-semibold">Corrections ({threads.length})</h3>
        {!threads.length && <p className="text-sm text-muted-foreground">No feedback on this version yet.</p>}
        <ul className="divide-y border-y">{threads.map(t=><li key={t.root.id}>
          <button disabled={!ready} className="w-full space-y-1 py-3 text-left text-sm hover:bg-muted" aria-pressed={focus===t.root.id} onClick={()=>go(t.root.id)}>
            <span className={'font-semibold '+(t.status==='resolve'?'text-muted-foreground':'text-primary')}>{threadLabel(t)}</span>
            <span className="block font-medium">{label(t.root.section)}</span>
            <span className="line-clamp-2">{t.root.message}</span>
          </button>
        </li>)}</ul>
      </aside>}
    </div>}
  </div>;
}
