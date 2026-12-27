-- Assignments are provisioned by an administrator, never from a browser.
create schema manuscript_review;
revoke all on schema manuscript_review from public, anon, authenticated;
create table manuscript_review.assignments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id),
  student_id uuid not null references public.profiles(id),
  supervisor_id uuid not null references public.profiles(id),
  school_id uuid not null,
  supervisor_label text not null check (length(trim(supervisor_label)) between 1 and 120),
  student_label text not null check (length(trim(student_label)) between 1 and 120),
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  check (student_id <> supervisor_id)
);
create unique index one_active_review on manuscript_review.assignments(project_id) where closed_at is null;
create index review_student on manuscript_review.assignments(student_id);
create index review_supervisor on manuscript_review.assignments(supervisor_id);
create table manuscript_review.copies (
  assignment uuid not null references manuscript_review.assignments,
  version int not null check(version>0),
  sent timestamptz not null default now(),
  title text not null, kind text not null, summary text not null,
  body jsonb not null, primary key(assignment,version)
);
create table manuscript_review.events (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity,
  assignment uuid not null, version int not null,
  foreign key(assignment,version) references manuscript_review.copies,
  created timestamptz not null default now(),
  actor text not null check(actor in ('student','supervisor')),
  action text not null check(action in ('comment','reply','addressed','resolve','reopen')),
  parent uuid references manuscript_review.events,
  section text, paragraph int, quote text, message text not null
);
create index review_events on manuscript_review.events(assignment,version);
create index review_parent on manuscript_review.events(parent,seq desc);
alter table manuscript_review.assignments enable row level security;
alter table manuscript_review.copies enable row level security;
alter table manuscript_review.events enable row level security;
revoke all on all tables in schema manuscript_review from public,anon,authenticated;

-- Text only. Never serialize the project, response data, editor state or file URLs.
create function manuscript_review.extract_text(chapters jsonb) returns jsonb
language sql immutable set search_path='' as $$
  with fields as (
    select c.key || '.' || f.key section, f.value #>> '{}' html
    from jsonb_each(chapters) c
    cross join lateral jsonb_each(case when jsonb_typeof(c.value)='object' then c.value else '{}' end) f
    where c.key in ('preliminaryPages','chapter1','chapter2','chapter3','chapter4','chapter5','references','appendices')
      and jsonb_typeof(f.value)='string'
      and f.key in ('abstract','acronyms','definitions','dedication','acknowledgement','declaration','approval','titlePage',
        'scope','background','introduction','significance','justification','generalObjective','researchQuestions',
        'specificObjectives','statementOfProblem','body','sampleSize','limitations','studyDesign','studySetting',
        'dissemination','dataCollection','dataManagement','qualityControl','samplingMethod','studyVariables',
        'studyPopulation','dataPresentation','inclusionExclusion','researchInstruments','ethicalConsiderations',
        'objectiveFindings','demographicCharacteristics','conclusions','recommendations','discussionOfFindings',
        'implicationsToNursingPractice','maps','tools','pictures','informationSheets','ethicalRequirements','content')
  ), lines as (
    select section, ord, trim(regexp_replace(replace(replace(replace(replace(replace(replace(
      line,'&nbsp;',' '),'&lt;','<'),'&gt;','>'),'&quot;','"'),'&#39;',''''),'&amp;','&'),'\s+',' ','g')) txt
    from fields cross join lateral regexp_split_to_table(
      regexp_replace(regexp_replace(regexp_replace(html,'</t[dh]>',' | ','gi'),
        '</?(p|div|li|h[1-6]|tr|br|blockquote)( [^>]*)?/?>',E'\n','gi'),'<[a-z!/]([^>]*)>','','gi'),
      E'[\r\n]+') with ordinality t(line,ord)
  )
  select coalesce(jsonb_object_agg(section,paragraphs),'{}') from (
    select section,jsonb_agg(txt order by ord) paragraphs from lines where txt<>'' group by section
  ) parts
$$;
revoke all on function manuscript_review.extract_text(jsonb) from public,anon,authenticated;

create function public.manuscript_review(p_action text, p_assignment uuid default null, p_input jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  who uuid := auth.uid();
  a manuscript_review.assignments%rowtype;
  prev manuscript_review.copies%rowtype;
  root manuscript_review.events%rowtype;
  viewer text;
  latest int;
  chosen int;
  snapshot jsonb;
  saved timestamptz;
  heading text;
  doc_type text;
  activity bigint;
  msg text := trim(coalesce(p_input->>'message',''));
  pos int;
  field text;
  passage text;
  status text;
begin
  if who is null or p_input is null or jsonb_typeof(p_input)<>'object' or octet_length(p_input::text)>12000 then
    raise exception 'Review unavailable.';
  end if;
  if p_action='list' then
    return coalesce((
      select jsonb_agg(jsonb_build_object('id',x.id,'project',x.project_id,'closed',x.closed_at is not null,
        'role',case when who=x.student_id then 'student' else 'supervisor' end,
        'partner',case when who=x.student_id then x.supervisor_label else x.student_label end,
        'title',coalesce(v.title,case when who=x.student_id then p.title end),'version',coalesce(v.version,0),
        'sent',v.sent,'open',(select count(*) from manuscript_review.events e where e.assignment=x.id and e.action='comment'
          and coalesce((select t.action from manuscript_review.events t where t.parent=e.id and t.action<>'reply'
            order by t.seq desc limit 1),'comment')<>'resolve'))
        order by x.closed_at nulls first,v.sent desc nulls last)
      from manuscript_review.assignments x join public.projects p on p.id=x.project_id and p.user_id=x.student_id
      left join lateral (select title,version,sent from manuscript_review.copies where assignment=x.id order by version desc limit 1) v on true
      where who=x.student_id or (who=x.supervisor_id and v.version is not null and x.closed_at is null and p.school_id=x.school_id
        and (select count(*) from public.profiles where id in (x.student_id,x.supervisor_id) and school_id=x.school_id)=2)
    ),'[]');
  end if;

  select * into a from manuscript_review.assignments
    where id=p_assignment and who in (student_id,supervisor_id) for update;
  if not found then raise exception 'Review unavailable.'; end if;
  viewer := case when who=a.student_id then 'student' else 'supervisor' end;
  if (viewer='supervisor' and p_action not in ('read','comment','reply','resolve','reopen')) or
     (viewer='student' and p_action not in ('read','preview','submit','reply','addressed')) then
    raise exception 'Action unavailable.';
  end if;
  perform 1 from public.projects where id=a.project_id and user_id=a.student_id
    and (school_id=a.school_id or (viewer='student' and p_action='read')) for share;
  if not found then raise exception 'Review unavailable.'; end if;
  if not (viewer='student' and p_action='read') then
    perform 1 from public.profiles where id in (a.student_id,a.supervisor_id) and school_id=a.school_id for share;
    if a.closed_at is not null or (select count(*) from public.profiles where id in (a.student_id,a.supervisor_id)
       and school_id=a.school_id)<>2 then raise exception 'Review unavailable.'; end if;
  end if;
  select * into prev from manuscript_review.copies where assignment=a.id order by version desc limit 1;
  latest := coalesce(prev.version,0);
  select coalesce(max(seq),0) into activity from manuscript_review.events where assignment=a.id;
  if viewer='supervisor' and latest=0 then raise exception 'Review unavailable.'; end if;
  if p_action='read' then
    chosen := coalesce((p_input->>'version')::int,latest);
    if chosen<least(1,latest) or chosen>latest then raise exception 'Unknown submission.'; end if;
    return jsonb_build_object('version',chosen,'latest',latest,'activity',activity,
      'body',coalesce((select body from manuscript_review.copies where assignment=a.id and version=chosen),'{}'),
      'copies',coalesce((select jsonb_agg(to_jsonb(c) - 'body' - 'assignment' order by version desc)
        from manuscript_review.copies c where assignment=a.id),'[]'),
      'events',coalesce((select jsonb_agg(to_jsonb(e) - 'assignment' order by seq) from manuscript_review.events e
        where assignment=a.id and version<=chosen),'[]'));
  end if;
  if p_action='preview' and viewer='student' then
    select manuscript_review.extract_text(chapters),updated_at,title,type into snapshot,saved,heading,doc_type
      from public.projects where id=a.project_id;
    return jsonb_build_object('body',snapshot,'saved',saved,'title',heading,'kind',doc_type);
  end if;
  if (p_input->>'version')::int is distinct from latest or (p_input->>'activity')::bigint is distinct from activity then
    raise exception 'Feedback or submission changed. Refresh before continuing.';
  end if;
  if length(msg)>1500 or (p_action in ('comment','reply','addressed','reopen') and msg !~ '\S') then
    raise exception 'Enter a note of up to 1,500 characters.';
  end if;
  if p_action='submit' and viewer='student' then
    select manuscript_review.extract_text(chapters),updated_at,title,type into snapshot,saved,heading,doc_type
      from public.projects where id=a.project_id;
    if saved is null or saved is distinct from (p_input->>'saved')::timestamptz then raise exception 'Saved draft changed. Preview it again.'; end if;
    if snapshot='{}' or octet_length(snapshot::text)>1500000 then raise exception 'Check the manuscript text and size.'; end if;
    if latest>0 and (msg !~ '\S' or (snapshot=prev.body and heading=prev.title)) then
      raise exception 'Save a change and describe it before resubmitting.';
    end if;
    insert into manuscript_review.copies values(a.id,latest+1,now(),heading,doc_type,msg,snapshot);
    return to_jsonb(latest+1);
  end if;
  if latest=0 then raise exception 'No submission.'; end if;
  if p_action='comment' and viewer='supervisor' then
    field := p_input->>'section';
    pos := (p_input->>'paragraph')::int;
    passage := prev.body->field->>pos;
    if pos<0 or passage is null or left(passage,500) is distinct from p_input->>'excerpt' then
      raise exception 'Select a submitted paragraph.';
    end if;
    insert into manuscript_review.events(assignment,version,actor,action,section,paragraph,quote,message)
      values(a.id,latest,viewer,p_action,field,pos,passage,msg);
  elsif p_action='reply' or (viewer='supervisor' and p_action in ('resolve','reopen')) or (viewer='student' and p_action='addressed') then
    select * into root from manuscript_review.events where assignment=a.id and id=(p_input->>'parent')::uuid and action='comment';
    if not found then raise exception 'Comment unavailable.'; end if;
    select action into status from manuscript_review.events where parent=root.id and action<>'reply' order by seq desc limit 1;
    if (coalesce(status,'comment')='resolve')<>(p_action='reopen') then raise exception 'Check the correction status.'; end if;
    if p_action='addressed' and (status='addressed' or not (prev.body ? root.section) or
      prev.body->root.section=(select body->root.section from manuscript_review.copies where assignment=a.id and version=root.version)
      or exists(select from manuscript_review.events where parent=root.id and action='reopen' and version=latest)) then
      raise exception 'Submit a revised section before marking it corrected.';
    end if;
    insert into manuscript_review.events(assignment,version,actor,action,parent,message)
      values(a.id,latest,viewer,p_action,root.id,msg);
  else raise exception 'Action unavailable.';
  end if;
  return 'true';
end $$;
revoke all on function public.manuscript_review(text,uuid,jsonb) from public,anon;
grant execute on function public.manuscript_review(text,uuid,jsonb) to authenticated;
