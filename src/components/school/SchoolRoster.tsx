import { useState } from 'react';
import { Copy, Download, Mail, Search, UserPlus, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { candidateList, type Candidate, type Invitation, type SchoolStatus } from '@/lib/schoolAccess';
import type { AccessRequest } from '@/pages/SchoolAccess';

const modes = { student:'Student', teacher:'Supervisor', bulk:'Class list' };
const hint = 'text-sm leading-6 text-muted-foreground';

function InviteForm({run}:{run:AccessRequest}) {
  const [mode,setMode]=useState<keyof typeof modes>('student');
  const [preview,setPreview]=useState<Candidate[]>([]);
  const [issue,setIssue]=useState('');
  const [reading,setReading]=useState(false);
  const [receipt,setReceipt]=useState('');
  const bulk=mode==='bulk';

  async function read(file?:File) {
    setPreview([]); setIssue(''); setReceipt('');
    if(!file) return;
    setReading(true);
    try {
      if(file.size>65536) throw Error('Use a CSV file no larger than 64 KB.');
      setPreview(candidateList(await file.text()));
    } catch(e) {setIssue(e instanceof Error?e.message:'Could not read this file.')}
    finally {setReading(false);}
  }

  return <section className="space-y-4 border-b pb-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-lg font-semibold"><UserPlus size={19}/>Invite members</h2>
      <div role="group" aria-label="Invitation type" className="flex flex-wrap gap-1 rounded-md bg-muted p-1">
        {(Object.keys(modes) as (keyof typeof modes)[]).map(m=>
          <Button key={m} size="sm" disabled={reading} variant={m===mode?'outline':'ghost'} aria-pressed={m===mode}
            onClick={()=>{setMode(m);setPreview([]);setIssue('');setReceipt('')}}>{modes[m]}</Button>)}
      </div>
    </div>
    <form key={mode} className="space-y-3" onSubmit={async e=>{
      e.preventDefault();
      const form=e.currentTarget, values=new FormData(form);
      const get=(k:string)=>String(values.get(k)??'').trim();
      const rows:Invitation[]=mode==='bulk'?preview:mode==='teacher'?[{role:mode,email:get('email')}]:
        [{role:mode,email:get('email'),registration:get('registration'),cohort:get('cohort')}];
      setReceipt('');
      if(!rows.length) return;
      if(await run('invite',{rows})) {
        setReceipt(rows.length===1?'Invitation created for '+rows[0].email+'.':rows.length+' invitations created.');
        form.reset(); setPreview([]);
      }
    }}>
      {bulk ? <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="grid min-w-0 gap-1 text-sm font-medium">Student list (CSV, up to 100 students)
            <Input className="max-w-full" type="file" accept=".csv,text/csv" required disabled={reading}
              onChange={e=>void read(e.target.files?.[0])}/>
          </label>
          <Button asChild variant="outline"><a download="school-class-list.csv" href="data:text/csv;charset=utf-8,email%2CHTIN%2Ccohort%0D%0A"><Download/>CSV template</a></Button>
        </div>
        {issue && <p role="alert" className="text-sm text-destructive">{issue}</p>}
        {preview.length>0 && <div className="max-h-64 overflow-auto rounded-md border" tabIndex={0} aria-label="Students to invite">
          <table className="w-full text-left text-sm">
            <caption className="p-2 text-left font-medium">Check all {preview.length} students before inviting</caption>
            <thead className="sticky top-0 bg-muted"><tr><th className="p-2">Email</th><th className="p-2">HTIN</th><th className="p-2">Cohort</th></tr></thead>
            <tbody>{preview.map(s=><tr className="border-t" key={s.email}><td className="p-2">{s.email}</td><td className="p-2">{s.registration}</td><td className="p-2">{s.cohort}</td></tr>)}</tbody>
          </table>
        </div>}
      </> : <div className="grid gap-3 text-sm font-medium sm:grid-cols-2 lg:grid-cols-4">
        <label className="grid min-w-0 gap-1 sm:col-span-2">{modes[mode]} email
          <Input name="email" type="email" autoComplete="off" required maxLength={254}/></label>
        {mode==='student' && <>
          <label className="grid min-w-0 gap-1">HTIN<Input name="registration" required minLength={3} maxLength={60} placeholder="DN/2026/001"/></label>
          <label className="grid min-w-0 gap-1">Cohort<Input name="cohort" required maxLength={60} placeholder="DN 2026"/></label>
        </>}
      </div>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={bulk && !preview.length}><UserPlus/>{bulk?'Invite class ('+preview.length+')':'Create invitation'}</Button>
        <p className={hint}>In-app only. Share the link with invitees. Invitations expire after 7 days.</p>
      </div>
      {receipt && <p role="status" className="font-medium">{receipt}</p>}
    </form>
  </section>;
}

export function SchoolRoster({status,run}:{status:SchoolStatus;run:AccessRequest}) {
  const [search,setSearch]=useState('');
  const [filter,setFilter]=useState('all');
  const [copy,setCopy]=useState('');
  const link=typeof window==='undefined'?'/school-access':window.location.origin+'/school-access';
  const rows=status.roster.filter(row=>{
    const state=row.active?'active':row.expired?'expired':'pending';
    return (filter==='all'||filter===state||filter===row.role) &&
      [row.email,row.name,row.cohort,row.registration].some(value=>value?.toLowerCase().includes(search.toLowerCase().trim()));
  });
  const students=status.roster.filter(r=>!r.expired && r.role==='student');
  return <>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className={hint}><strong className="text-foreground">{students.length} / {status.capacity} student places</strong> including {students.filter(s=>!s.active).length} pending</p>
      <Button variant="outline" onClick={async()=>{
        try {await navigator.clipboard.writeText(link);setCopy('School link copied.')}
        catch {setCopy(link)}
      }}><Copy/>Copy school link</Button>
      {copy && <p className="w-full select-all text-sm" role="status">{copy}</p>}
    </div>
    <InviteForm run={run}/>
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="mr-auto flex items-center gap-2 text-lg font-semibold"><Users size={19}/>Register ({rows.length})</h2>
        <label className="relative min-w-0"><Search size={16} className="absolute left-3 top-3 text-muted-foreground"/>
          <Input type="search" aria-label="Search register" className="pl-9" value={search} placeholder="Name, email, HTIN or cohort" onChange={e=>setSearch(e.target.value)}/></label>
        <select aria-label="Filter register" className="min-h-11 rounded-md border bg-background px-3 text-sm" value={filter} onChange={e=>setFilter(e.target.value)}>
          <option value="all">All members</option><option value="student">Students</option><option value="teacher">Supervisors</option>
          <option value="pending">Pending</option><option value="active">Active</option><option value="expired">Expired</option>
        </select>
      </div>
      {!rows.length && <p className={hint}>{status.roster.length?'No matching members.':'No invitations yet.'}</p>}
      <ul className="divide-y">
        {rows.map(row=><li key={row.id} className="grid items-center gap-3 py-4 text-sm md:grid-cols-[minmax(0,1fr)_10rem_auto]">
          <div className="space-y-1"><strong>{row.name || row.email}</strong>{row.name && <p>{row.email}</p>}
            <p className={hint}>{row.role==='teacher'?'Supervisor':'Student · '+row.registration+' · '+row.cohort}</p>
          </div>
          <span className={row.active?'font-medium text-emerald-700':'text-muted-foreground'}>{row.active?'Active':row.expired?'Expired':'Pending until '+new Date(row.expires).toLocaleDateString('en-GB')}</span>
          <div className="flex flex-wrap gap-2 md:justify-end">
            {!row.active && !row.expired && <Button asChild variant="outline" size="sm">
              <a href={'mailto:'+encodeURIComponent(row.email)+'?subject=UHPAB%20Study%20invitation&body='+encodeURIComponent('Your school has invited you to UHPAB Study. Sign in or register with this email address to review your invitation: '+link)}><Mail/>Draft email</a>
            </Button>}
            <Button variant="outline" size="sm" onClick={()=>void run('revoke',{id:row.id,active:row.active},
              row.active?'End access for '+row.email+'? Current supervision assignments will close. Saved work will remain.':'Cancel this invitation for '+row.email+'?')}>
              {row.active?'End access':'Cancel invite'}
            </Button>
          </div>
        </li>)}
      </ul>
    </section>
  </>;
}
