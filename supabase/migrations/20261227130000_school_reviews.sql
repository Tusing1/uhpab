-- Schools coordinate a title only after the student requests supervision.
-- The existing submitted-text service remains the sole entry to manuscripts.
create schema review_access;
revoke all on schema review_access from public,anon,authenticated;
grant usage on schema review_access to authenticated;
create table manuscript_review.requests (
  project uuid primary key references public.projects(id),
  student uuid not null references public.profiles(id),
  school uuid not null, requested timestamptz not null default now(),
  withdrawn timestamptz
);
create index review_request_school on manuscript_review.requests(school,student);
alter table manuscript_review.assignments
  add column manager uuid references public.profiles(id),
  add column deadline date,
  add column due_version int,
  add column revision int not null default 1,
  add column changed_by uuid references public.profiles(id);
create index review_managed_project on manuscript_review.assignments(project_id,school_id) where manager is not null;
create table manuscript_review.alerts (
  id uuid primary key default gen_random_uuid(),
  recipient uuid not null, assignment uuid not null references manuscript_review.assignments(id),
  kind text not null, thread uuid, created timestamptz not null default clock_timestamp(), seen timestamptz
);
create index review_alerts_inbox on manuscript_review.alerts(recipient,created desc);
create index review_alerts_assignment on manuscript_review.alerts(assignment);
alter table manuscript_review.requests enable row level security;
alter table manuscript_review.alerts enable row level security;
revoke all on manuscript_review.requests,manuscript_review.alerts from public,anon,authenticated;

-- Restrict the older school-staff SELECT policy, even after a review ends.
create function review_access.private_draft(target uuid) returns boolean language sql stable security definer set search_path='' as $$
  select auth.uid() is not null and exists (select from manuscript_review.requests where project=target)
$$;
revoke all on function review_access.private_draft(uuid) from public,anon;
grant execute on function review_access.private_draft(uuid) to authenticated;
create policy review_draft_owner_only on public.projects as restrictive for select to authenticated
  using(user_id=(select auth.uid()) or not review_access.private_draft(id));

create function manuscript_review.notify_change() returns trigger language plpgsql security definer set search_path='' as $$
declare
  a manuscript_review.assignments%rowtype;
  action text;
  target uuid;
  note uuid;
begin
  if tg_table_name='assignments' then
    a:=new;
    action:=case when a.closed_at is not null then 'closed' when tg_op='INSERT' then 'assigned' else 'deadline' end;
    target:=a.student_id;
    if action='deadline' and exists(select from manuscript_review.copies where assignment=a.id) then
      insert into manuscript_review.alerts(recipient,assignment,kind) values(a.supervisor_id,a.id,action);
    end if;
  else
    select * into strict a from manuscript_review.assignments where id=new.assignment;
    if tg_table_name='copies' then
      action:=case when new.version=1 then 'submitted' else 'resubmitted' end;
      target:=a.supervisor_id;
    else
      action:=new.action;
      note:=coalesce(new.parent,new.id);
      target:=case when new.actor='student' then a.supervisor_id else a.student_id end;
    end if;
  end if;
  insert into manuscript_review.alerts(recipient,assignment,kind,thread) values(target,a.id,action,note);
  return new;
end $$;
revoke all on function manuscript_review.notify_change() from public,anon,authenticated;
create trigger review_assigned after insert or update of deadline,closed_at on manuscript_review.assignments
  for each row execute function manuscript_review.notify_change();
create trigger review_submitted after insert on manuscript_review.copies
  for each row execute function manuscript_review.notify_change();
create trigger review_message after insert on manuscript_review.events
  for each row execute function manuscript_review.notify_change();

-- Removing a roster entry ends access permanently, including if the person later rejoins.
create function manuscript_review.end_membership() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' and (new.user_id,new.school_id,new.role) is not distinct from (old.user_id,old.school_id,old.role) then return null; end if;
  update manuscript_review.assignments set closed_at=clock_timestamp(),revision=revision+1
    where school_id=old.school_id and old.user_id in (student_id,supervisor_id) and manager is not null and closed_at is null;
  update manuscript_review.requests set withdrawn=clock_timestamp()
    where student=old.user_id and school=old.school_id and withdrawn is null;
  return null;
end $$;
revoke all on function manuscript_review.end_membership() from public,anon,authenticated;
create trigger review_membership_ended after delete or update of user_id,school_id,role on public.school_memberships
  for each row execute function manuscript_review.end_membership();

-- No text, private notes, comments or response data in this progress projection.
create view manuscript_review.progress as
select a.id, a.school_id, a.project_id, a.student_id, a.supervisor_id, a.supervisor_label,
       a.revision,a.deadline,a.due_version,a.manager,a.closed_at, coalesce(v.version,0) version,v.sent,
       coalesce(v.version,0)<a.due_version and a.deadline<(now() at time zone 'Africa/Kampala')::date overdue,
       (select (due.sent at time zone 'Africa/Kampala')::date>a.deadline from manuscript_review.copies due
        where due.assignment=a.id and due.version=a.due_version) late,
       s.outstanding,s.ready,s.total
from manuscript_review.assignments a
left join lateral (select version,sent from manuscript_review.copies where assignment=a.id order by version desc limit 1) v on true
cross join lateral (
  select count(*) total, count(*) filter(where coalesce(t.action,'comment')<>'resolve') outstanding,
    count(*) filter(where t.action='addressed') ready
  from manuscript_review.events e left join lateral (
    select action from manuscript_review.events where parent=e.id and action<>'reply' order by seq desc limit 1
  ) t on true where e.assignment=a.id and e.action='comment'
) s;
revoke all on manuscript_review.progress from public,anon,authenticated;

create function review_access.school_reviews(p_action text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  school_id_ uuid;
  membership text;
  project_id_ uuid:=(p_input->>'project')::uuid;
  teacher uuid;
  d date:=(p_input->>'deadline')::date;
  today date:=(now() at time zone 'Africa/Kampala')::date;
  student_name text;
  teacher_name text;
  req manuscript_review.requests%rowtype;
  a manuscript_review.assignments%rowtype;
  n int;
begin
  if who is null or p_input is null or jsonb_typeof(p_input)<>'object' or octet_length(p_input::text)>5000 then
    raise exception 'Sign in and try again.';
  end if;
  select m.school_id,m.role into school_id_,membership from public.school_memberships m
    join public.profiles p on p.id=m.user_id and p.school_id=m.school_id where m.user_id=who for share of m,p;

  if p_action='alerts' then
    return coalesce((select jsonb_agg(row_to_json(x) order by x.created desc) from (
      select t.id,t.kind,t.created,t.thread,t.assignment,assignment_row.project_id project,
        case when who=assignment_row.student_id then assignment_row.supervisor_label else assignment_row.student_label end partner
      from manuscript_review.alerts t join manuscript_review.assignments assignment_row on assignment_row.id=t.assignment
      join public.projects p on p.id=assignment_row.project_id and p.user_id=assignment_row.student_id
      where t.recipient=who and t.seen is null and (who=assignment_row.student_id or
       (who=assignment_row.supervisor_id and assignment_row.closed_at is null and p.school_id=assignment_row.school_id and
        (select count(*) from public.profiles where id in (assignment_row.student_id,assignment_row.supervisor_id) and school_id=assignment_row.school_id)=2))
      order by t.created desc limit 50
    )x),'[]');
  elsif p_action='seen' then
    update manuscript_review.alerts set seen=now() where recipient=who and seen is null and id in
      (select value::uuid from jsonb_array_elements_text(p_input->'ids'));
    return 'true';
  elsif p_action='workspace' then
    return jsonb_build_object('role',membership,'today',today,
      'requested',coalesce((select jsonb_agg(r.project) from manuscript_review.requests r where
        r.school=school_id_ and r.student=who and r.withdrawn is null),'[]'),
      'deadlines',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'deadline',x.deadline,'target',x.due_version,'overdue',x.overdue,'late',x.late))
        from manuscript_review.progress x where x.closed_at is null and x.school_id=school_id_ and x.manager is not null
        and (x.student_id=who or (x.supervisor_id=who and x.version>0))),'[]'),
      'teachers',case when membership in ('admin','owner') then coalesce((select jsonb_agg(jsonb_build_object(
        'id',p.id,'name',coalesce(nullif(trim(p.name),''),'Supervisor')||' · '||left(p.id::text,6)) order by p.name)
        from public.school_memberships m join public.profiles p on m.user_id=p.id and m.school_id=p.school_id
        where m.school_id=school_id_ and m.role='teacher'),'[]') else '[]'::jsonb end,
      'register',case when membership in ('admin','owner') then coalesce((select jsonb_agg(jsonb_build_object(
        'project',r.project,'title',p.title,'kind',p.type,'requested',r.requested,'student',coalesce(nullif(trim(s.name),''),'Student'),
        'registration',coalesce(nullif(trim(s.htin),''),left(s.id::text,8)),'cohort',m.cohort,'id',x.id,
        'supervisor',x.supervisor_label,'teacher',x.supervisor_id,'revision',x.revision,'deadline',x.deadline,'target',x.due_version,
        'overdue',x.overdue,'late',x.late,'version',x.version,'sent',x.sent,'outstanding',x.outstanding,'ready',x.ready,'total',x.total)
        order by r.requested desc) from manuscript_review.requests r
        join public.projects p on p.id=r.project and p.user_id=r.student and p.school_id=r.school
        join public.profiles s on s.id=r.student and s.school_id=r.school
        join public.school_memberships m on m.user_id=r.student and m.school_id=r.school and m.role='student'
        left join manuscript_review.progress x on x.project_id=r.project and x.school_id=r.school and x.closed_at is null
        where r.school=school_id_ and r.withdrawn is null),'[]') else '[]'::jsonb end);
  end if;

  if membership='student' and p_action in ('request','withdraw') then
    perform 1 from public.projects where id=project_id_ and user_id=who and school_id=school_id_ and type in ('proposal','report') for update;
    if not found or exists(select from manuscript_review.assignments where project_id=project_id_ and closed_at is null) then
      raise exception 'Check your school and current assignment.';
    end if;
    if p_action='request' then
      insert into manuscript_review.requests(project,student,school) values(project_id_,who,school_id_)
        on conflict(project) do update set requested=now(),withdrawn=null,school=excluded.school
        where manuscript_review.requests.withdrawn is not null and manuscript_review.requests.student=who;
    else
      update manuscript_review.requests set withdrawn=now() where project=project_id_ and student=who and school=school_id_ and withdrawn is null;
    end if;
    if not found then raise exception 'Request changed. Refresh and try again.'; end if;
    return 'true';
  end if;

  if membership is null or membership not in ('admin','owner') or p_action not in ('assign','deadline','close','replace') then
    raise exception 'School administrator access required.';
  end if;
  select r.* into req from manuscript_review.requests r join public.projects p
    on p.id=r.project and p.school_id=r.school and p.user_id=r.student
    where r.project=project_id_ and r.school=school_id_ and r.withdrawn is null for update of r;
  if not found then raise exception 'Request unavailable.'; end if;
  select coalesce(nullif(trim(p.name),''),'Student') into student_name from public.profiles p
    join public.school_memberships m on m.school_id=p.school_id and m.user_id=p.id
    where p.school_id=school_id_ and p.id=req.student and m.role='student' for share of p,m;
  if not found then raise exception 'Student unavailable.'; end if;
  if p_action in ('assign','replace') then
    teacher:=(p_input->>'supervisor')::uuid;
    select coalesce(nullif(trim(p.name),''),'Supervisor') into teacher_name from public.profiles p
      join public.school_memberships m on m.school_id=p.school_id and m.user_id=p.id
      where p.school_id=school_id_ and p.id=teacher and m.role='teacher' for share of p,m;
    if not found then raise exception 'Choose a supervisor from this school.'; end if;
  end if;
  if p_action<>'close' and (d is null or not isfinite(d) or d<today or d>today+730) then
    raise exception 'Choose a deadline from today through the next two years.';
  end if;
  select * into a from manuscript_review.assignments where project_id=project_id_ and closed_at is null for update;
  if p_action='assign' then
    if found or req.requested is distinct from (p_input->>'requested')::timestamptz then raise exception 'Request changed. Refresh before assigning.'; end if;
  else
    if not found or a.manager is null or a.school_id<>school_id_ or a.id is distinct from (p_input->>'id')::uuid
      or a.revision is distinct from (p_input->>'revision')::int then raise exception 'Assignment changed. Refresh before continuing.'; end if;
    select coalesce(max(version),0) into n from manuscript_review.copies where assignment=a.id;
    if n is distinct from (p_input->>'version')::int then raise exception 'A new submission arrived. Refresh before continuing.'; end if;
    if p_action='deadline' then
      update manuscript_review.assignments set deadline=d,due_version=n+1,changed_by=who,revision=revision+1 where id=a.id;
      return 'true';
    end if;
    if p_action='replace' and a.supervisor_id=teacher then raise exception 'Select a different supervisor.'; end if;
    update manuscript_review.assignments set closed_at=now(),changed_by=who,revision=revision+1 where id=a.id;
    if p_action='close' then
      update manuscript_review.requests set withdrawn=now() where project=project_id_;
      return 'true';
    end if;
  end if;
  insert into manuscript_review.assignments(project_id,student_id,supervisor_id,school_id,student_label,supervisor_label,
    manager,changed_by,deadline,due_version)
    values(project_id_,req.student,teacher,school_id_,left(student_name,120),left(teacher_name,120),who,who,d,1)
    returning id into a.id;
  return to_jsonb(a.id);
end $$;
revoke all on function review_access.school_reviews(text,jsonb) from public,anon;
grant execute on function review_access.school_reviews(text,jsonb) to authenticated;
create function public.school_reviews(p_action text,p_input jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$
  select review_access.school_reviews(p_action,p_input)
$$;
revoke all on function public.school_reviews(text,jsonb) from public,anon;
grant execute on function public.school_reviews(text,jsonb) to authenticated;
