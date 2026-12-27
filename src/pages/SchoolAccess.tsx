import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowRight, GraduationCap, RefreshCw, ShieldCheck } from 'lucide-react';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { WorkspacePage } from '@/components/workspace/WorkspacePage';
import { SchoolRoster } from '@/components/school/SchoolRoster';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { schoolAccess, type AccessAction, type SchoolStatus } from '@/lib/schoolAccess';
import type { Json } from '@/integrations/supabase/types';

export type AccessRequest=(action:AccessAction,input:Json,question?:string)=>Promise<boolean>;
type Props={status:SchoolStatus;run:AccessRequest};
const roles={owner:'School administrator',admin:'School administrator',teacher:'Supervisor',student:'Student'};
const hint='text-sm leading-6 text-muted-foreground';

function Applications({status,run}:Props) {
  const app=status.application;
  if(app && !app.decision) return <section className="space-y-3 border-t pt-5">
    <h2 className="text-lg font-semibold">{app.name}</h2>
    <p className={hint}>Awaiting independent verification. School administration is not active yet.</p>
    <Button variant="outline" onClick={()=>void run('withdraw',{id:app.id},'Withdraw the application for '+app.name+'?')}>Withdraw application</Button>
  </section>;
  return <section className="space-y-3 border-t pt-5">
    {app && <p role="status" className={hint}>{app.name}: {app.decision}. {app.reason}</p>}
    <details>
      <summary className="cursor-pointer py-2 font-semibold">Register a school as its administrator</summary>
      <p className={hint}>Applications are reviewed independently. Use the institution’s official name and code.</p>
      <form className="mt-4 grid gap-4 text-sm font-medium sm:grid-cols-2" onSubmit={e=>{
        e.preventDefault();
        const data=new FormData(e.currentTarget);
        void run('apply',Object.fromEntries(Array.from(data,([key,value])=>[key,String(value).trim()])));
      }}>
        <label className="space-y-1">Institution name<Input name="name" minLength={3} maxLength={140} required/></label>
        <label className="space-y-1">Official school code<Input name="code" minLength={2} maxLength={40} required/></label>
        <label className="space-y-1">District<Input name="district" minLength={2} maxLength={80} required/></label>
        <label className="space-y-1">Your position<Input name="designation" minLength={3} maxLength={100} required/></label>
        <Button type="submit" className="justify-self-start">Submit for verification</Button>
      </form>
    </details>
  </section>;
}

function Verification({status,run}:Props) {
  const [query,setQuery]=useState('');
  const visible=status.queue.filter(app=>[app.name,app.district,app.email,app.code].join(' ').toLowerCase().includes(query.toLowerCase().trim()));
  return <section className="space-y-4 border-t pt-5">
    <h2 className="flex items-center gap-2 text-lg font-semibold"><ShieldCheck size={19}/>School verification ({status.queue.length})</h2>
    {!status.queue.length && <p className={hint}>No applications awaiting review.</p>}
    {status.queue.length>1 && <Input type="search" aria-label="Find application" placeholder="School, code, district or email" value={query} onChange={e=>setQuery(e.target.value)}/>}
    {!!status.queue.length && !visible.length && <p role="status">No matching applications.</p>}
    {visible.map(app=><form key={app.id} className="space-y-3 border-b pb-5 text-sm" onSubmit={e=>{
      e.preventDefault();
      const data=new FormData(e.currentTarget);
      const choice=(e.nativeEvent as SubmitEvent).submitter?.getAttribute('value');
      if(choice!=='approve' && choice!=='decline') return;
      const approve=choice==='approve';
      const reason=String(data.get('reason')).trim();
      if(reason.length<10) {
        const field=e.currentTarget.elements.namedItem('reason') as HTMLTextAreaElement;
        field.setCustomValidity('Enter a decision note of at least 10 characters.');
        field.reportValidity();
        return;
      }
      void run(approve?'approve':'decline',{id:app.id,reason,checked:data.has('checked')},
        approve?'Activate '+app.name+' with '+app.email+' as administrator?':'Decline the application for '+app.name+'?');
    }}>
      <div><strong>{app.name} · {app.code}</strong><p className={hint}>{app.district} · {app.designation} · {app.email}</p></div>
      <p className={hint}>Received {new Date(app.created).toLocaleString('en-GB',{timeZone:'Africa/Kampala'})} EAT</p>
      <label className="block space-y-1">Decision note (visible to the applicant)<Textarea name="reason" required minLength={10} maxLength={400} onInput={e=>e.currentTarget.setCustomValidity('')}/></label>
      <label className="flex items-start gap-2"><input className="mt-1" type="checkbox" name="checked" required/>I independently confirmed the institution, official code and applicant’s authority through an official school contact.</label>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" value="approve">Approve school</Button>
        <Button type="submit" formNoValidate value="decline" variant="outline">Decline</Button>
      </div>
    </form>)}
  </section>;
}

export function SchoolPanel({status,run}:Props) {
  const admin=status.role==='owner'||status.role==='admin';
  return <>
    {status.verifier && <Verification status={status} run={run}/>}
    {status.role && <section className="flex flex-wrap items-center justify-between gap-4 border-b pb-5">
      <div><p className="text-sm font-medium text-primary">{roles[status.role]}</p>
        <h2 className="mt-1 text-xl font-semibold">{status.school}</h2>
      </div>
      <Button asChild><Link to="/manuscript-review">{admin?'Review register':status.role==='teacher'?'Assigned reviews':'Supervisor review'}<ArrowRight/></Link></Button>
    </section>}
    {status.offers.map(o=><section key={o.id} className="space-y-3 border-b pb-5">
      <h2 className="text-lg font-semibold">{o.active?'Active membership':'Invitation from '+o.school}</h2>
      <p>{roles[o.role]}{o.registration && ' · HTIN '+o.registration+' · '+o.cohort}</p>
      {o.active ? <Button variant="outline" onClick={()=>void run('leave',{id:o.id},'Leave '+o.school+'? Current assignments will close. Saved work and previous submissions will remain.')}>Leave school</Button>
        : <>
          <p className={hint}>Expires {new Date(o.expires).toLocaleString('en-GB',{timeZone:'Africa/Kampala',dateStyle:'medium',timeStyle:'short'})} EAT. {status.role?'Your account is already linked to a school.':
            'Joining updates your school'+(o.registration?' and registered HTIN':'')+' and withdraws any pending school application. Private drafts are not shared.'}</p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={!!status.role} onClick={()=>void run('accept',{id:o.id},'Join '+o.school+' as '+roles[o.role]+'?')}>Accept invitation</Button>
            <Button variant="outline" onClick={()=>void run('reject',{id:o.id},'Decline this invitation from '+o.school+'?')}>Decline</Button>
          </div>
        </>}
    </section>)}
    {!status.role && !status.offers.length && !status.verifier && !status.application && <div className="space-y-1">
      <h2 className="text-lg font-semibold">No pending invitations</h2>
      <p className={hint}>Ask your school to invite your sign-in email. You can continue working on personal projects.</p>
    </div>}
    {status.role==='student' && <p className={hint}>Request supervision from a project created after joining your school. Only submitted copies go to your supervisor. <Link className="font-semibold text-primary underline" to="/projects">My research work</Link></p>}
    {admin && <SchoolRoster status={status} run={run}/>}
    {!status.role && <Applications status={status} run={run}/>}
  </>;
}

export default function SchoolAccess() {
  const {user}=useAuth();
  const lock=useRef(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [receipt,setReceipt]=useState('');
  const status=useQuery({queryKey:['school-access',user?.id],enabled:!!user?.id,gcTime:0,retry:false,
    refetchInterval:60000,
    queryFn:async()=>await schoolAccess('status') as unknown as SchoolStatus});
  const run:AccessRequest=async(action,input,question)=>{
    if(lock.current || (question && !window.confirm(question))) return false;
    lock.current=true;setBusy(true);setError('');setReceipt('');
    try {
      await schoolAccess(action,input);
      // Refresh the profile and project context before another school-linked write.
      if(action==='accept'||action==='leave') window.location.replace('/school-access');
      else {
        const result=await status.refetch();
        const messages={apply:'Application sent for verification.',withdraw:'Application withdrawn.',approve:'School verified and administrator activated.',decline:'Application declined.',reject:'Invitation declined.',revoke:'School register updated.',invite:''};
        setReceipt(result.isError?'Update saved. Refresh to see the latest register.':messages[action]);
      }
      return true;
    } catch(e) {
      setError(e instanceof Error?e.message:'Check your connection and refresh.');
      return false;
    } finally {lock.current=false;setBusy(false)}
  };
  return <DashboardLayout><WorkspacePage className="max-w-5xl space-y-6 pb-10 [overflow-wrap:anywhere]">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b pb-5">
      <div className="flex min-w-0 items-center gap-3">
        <GraduationCap size={28} className="shrink-0 text-primary"/>
        <div className="min-w-0"><h1 className="text-2xl font-semibold">School access</h1><p className={hint}>{user?.email}</p></div>
      </div>
      <Button variant="outline" disabled={busy || status.isFetching} onClick={()=>{setError('');void status.refetch()}}><RefreshCw/>Refresh</Button>
    </header>
    {status.isLoading && <p role="status">Checking school access...</p>}
    {(busy || receipt) && <p className="text-sm font-medium text-primary" role="status">{busy?'Saving school update...':receipt}</p>}
    {status.isError && <p role="alert">{status.error.message}</p>}
    {error && <p className="sticky top-16 z-10 rounded-md border border-destructive bg-background p-3 text-sm text-destructive" role="alert">{error}</p>}
    {!status.isError && status.data && <fieldset key={user?.id} className="min-w-0 space-y-6" disabled={busy} aria-busy={busy}>
      <SchoolPanel status={status.data} run={run}/>
    </fieldset>}
  </WorkspacePage></DashboardLayout>;
}
