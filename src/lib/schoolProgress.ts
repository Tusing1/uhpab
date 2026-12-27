import type { Assignment, Deadline, RegisterRow, SchoolWorkspace } from './manuscriptReview';

export function progress(row:RegisterRow) {
  if(!row.id) return 'Unassigned';
  if(!row.version) return 'Awaiting submission';
  if(row.outstanding) return row.ready===row.outstanding?'Ready to check':'Corrections open';
  return row.total?'Corrections resolved':'Submitted';
}

export function workload(school:SchoolWorkspace) {
  const byTeacher=new Map(school.teachers.map(t=>[t.id,{...t,projects:0,waiting:0,overdue:0,ready:0,open:0}]));
  for(const row of school.register) {
    const load=row.teacher && byTeacher.get(row.teacher);
    if(!load || !row.id) continue;
    load.projects++;
    if(!row.version) load.waiting++;
    if(row.overdue) load.overdue++;
    load.ready+=row.ready;
    load.open+=row.outstanding;
  }
  return [...byTeacher.values()].sort((a,b)=>a.projects-b.projects || a.name.localeCompare(b.name));
}

export function reviewQueue(items:Assignment[],deadlines:Deadline[],role:Assignment['role']) {
  const due=new Map(deadlines.map(d=>[d.id,d]));
  return items.filter(a=>a.role===role && !a.closed).map(a=>{
    const d=due.get(a.id);
    const waiting=!!d && a.version<d.target;
    const next=role==='student'
      ? !a.version?'Submit your first copy':a.open?'Review corrections':waiting?'Submit revision':'Check feedback'
      : a.open?'Review corrections':'Open submission';
    return {assignment:a,due:d,next,priority:d?.overdue?0:waiting?1:a.open?2:3};
  }).sort((a,b)=>a.priority-b.priority ||
    (a.due?.deadline??'').localeCompare(b.due?.deadline??'') || a.assignment.title.localeCompare(b.assignment.title));
}

// Export only the current register projection. Never include emails, draft text or comments.
export function progressCsv(rows:RegisterRow[]) {
  const cell=(value:unknown)=>{
    const text=String(value??'').replace(/[\r\n\t]+/g,' ').trim();
    const safe=/^[=+@\-＝＋＠－]/.test(text)?"'"+text:text;
    return '"'+safe.replace(/"/g,'""')+'"';
  };
  const headings=['Student','HTIN','Cohort','Project','Type','Supervisor','Progress','Submitted version',
    'Due version','Deadline (EAT)','Deadline status','Unresolved','Ready to check','Resolved'];
  const data=rows.map(r=>[r.student,r.registration,r.cohort,r.title,r.kind,r.supervisor,progress(r),
    r.version||'',r.target,r.deadline,!r.deadline?'':r.overdue?'Overdue':r.version<r.target?'Due':r.late?'Submitted late':'On time',
    r.outstanding,r.ready,r.id?r.total-r.outstanding:'']);
  return '\uFEFF'+[headings,...data].map(line=>line.map(cell).join(',')).join('\r\n')+'\r\n';
}
