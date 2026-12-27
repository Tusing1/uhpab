-- A roster is not permission to read a student's working material.
drop policy if exists projects_select_school_staff on public.projects;
drop policy if exists review_results_select_school_staff on public.review_results;
drop policy if exists assignments_staff_manage on public.assignments;
drop policy if exists subscriptions_select_own_or_school_staff on public.subscriptions;
create policy subscriptions_personal on public.subscriptions for select to authenticated using(user_id=(select auth.uid()));
drop policy if exists submissions_select_participants on public.submissions;
create policy submissions_personal on public.submissions for select to authenticated using(student_id=(select auth.uid()));
drop policy if exists school_memberships_select_own_school on public.school_memberships;
create policy personal_membership on public.school_memberships for select to authenticated using(user_id=(select auth.uid()));
revoke insert,update,delete on public.schools,public.school_memberships from anon,authenticated;

create schema school_access;
revoke all on schema school_access from public,anon,authenticated;
grant usage on schema school_access to authenticated;
create table school_access.verifiers (
  user_id uuid primary key references public.profiles, created timestamptz not null default now()
);
create table school_access.applications (
  id uuid primary key default gen_random_uuid(), applicant uuid not null references public.profiles,
  email text not null, institution text not null, district text not null, designation text not null,
  code text not null, created timestamptz not null default now(), decision text check (decision in ('approved','declined','withdrawn')),
  reviewer uuid references public.profiles, decided timestamptz, reason text, school uuid unique references public.schools,
  check (reviewer is distinct from applicant)
);
create unique index school_open_application on school_access.applications(applicant) where decision is null;
create unique index verified_school_code on school_access.applications(code) where decision='approved';
create index school_applicant_history on school_access.applications(applicant,created desc);
create index school_verification_history on school_access.applications(reviewer);
create table school_access.invitations (
  id uuid primary key default gen_random_uuid(), school uuid not null references public.schools,
  issuer uuid not null references public.profiles, email text not null,
  role text not null check(role in ('teacher','student')), registration text, cohort text,
  created timestamptz not null default now(), expires timestamptz not null default now()+interval '7 days',
  member uuid references public.profiles, accepted timestamptz, ended timestamptz, ended_by uuid references public.profiles,
  outcome text check(outcome in ('cancelled','declined','expired','revoked','left')),
  check ((role='student')=(registration is not null))
);
create unique index school_one_invite on school_access.invitations(school,email) where ended is null;
create unique index school_registration on school_access.invitations(school,registration) where ended is null;
create index school_invitee on school_access.invitations(email,expires);
create index school_invitation_issuer on school_access.invitations(issuer);
create index school_invitation_member on school_access.invitations(member);
create index school_invitation_closed on school_access.invitations(ended_by);
alter table school_access.verifiers enable row level security;
alter table school_access.applications enable row level security;
alter table school_access.invitations enable row level security;
revoke all on all tables in schema school_access from public,anon,authenticated;

-- Verified HTIN is authoritative in the review register, not editable profile text.
create function school_access.guard_registration() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.htin is distinct from old.htin and exists(
    select from school_access.invitations i where i.member=new.id and i.school=new.school_id
      and i.role='student' and i.ended is null and new.htin is distinct from i.registration
  ) then raise exception 'Ask your school to correct your registered HTIN.'; end if;
  return new;
end $$;
revoke all on function school_access.guard_registration() from public,anon,authenticated;
create trigger verified_registration before update of htin on public.profiles for each row execute function school_access.guard_registration();

create function school_access.manage(p_action text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid();
  mail text;
  verifier boolean;
  school_id_ uuid;
  access_role text;
  school_name_ text;
  capacity int;
  target uuid:=(p_input->>'id')::uuid;
  app school_access.applications%rowtype;
  invite school_access.invitations%rowtype;
  batch jsonb:=p_input->'rows';
  item jsonb;
  address text;
  reg text;
  group_name text;
  kind text;
  used int;
  idx int:=0;
  note text:=trim(coalesce(p_input->>'reason',''));
begin
  if actor is null or jsonb_typeof(p_input) is distinct from 'object' or octet_length(p_input::text)>65536 then
    raise exception 'Sign in and check the request.';
  end if;
  select lower(trim(u.email)) into mail from auth.users u where u.id=actor and u.email_confirmed_at is not null
    and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now());
  if coalesce(mail,'')='' then raise exception 'Confirm your sign-in email before using school access.'; end if;
  select exists(select from school_access.verifiers v where v.user_id=actor) into verifier;
  if p_action<>'status' then
    perform 1 from public.profiles where id=actor for update;
    if not found then raise exception 'Profile unavailable.'; end if;
  end if;
  select m.school_id,m.role,s.name,s.student_limit into school_id_,access_role,school_name_,capacity
    from public.school_memberships m join public.profiles p on p.id=m.user_id and p.school_id=m.school_id
    join public.schools s on s.id=m.school_id where m.user_id=actor;

  if p_action='status' then
    return jsonb_build_object('role',access_role,'school',school_name_,'capacity',capacity,'verifier',verifier,
      'application',(select jsonb_build_object('id',a.id,'name',a.institution,'decision',a.decision,'reason',a.reason)
        from school_access.applications a where a.applicant=actor order by created desc,id desc limit 1),
      'queue',case when verifier then coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'name',a.institution,
        'district',a.district,'email',a.email,'designation',a.designation,'code',a.code,'created',a.created) order by a.created)
        from school_access.applications a where a.decision is null and a.applicant<>actor),'[]') else '[]'::jsonb end,
      'offers',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'school',s.name,'role',i.role,'registration',i.registration,
        'cohort',i.cohort,'expires',i.expires,'active',i.member is not null) order by i.created desc)
        from school_access.invitations i join public.schools s on s.id=i.school where i.ended is null
        and (i.member=actor or (i.email=mail and i.member is null and i.expires>now()))),'[]'),
      'roster',case when access_role in ('owner','admin') then coalesce((select jsonb_agg(jsonb_build_object(
        'id',i.id,'email',i.email,'role',i.role,'registration',i.registration,'cohort',i.cohort,'expires',i.expires,
        'name',p.name,'active',i.member is not null,'expired',i.member is null and i.expires<=now()) order by i.created desc,i.email)
        from school_access.invitations i left join public.profiles p on p.id=i.member where i.school=school_id_ and i.ended is null),'[]') else '[]'::jsonb end);
  end if;
  if p_action='apply' then
    if exists(select from public.school_memberships where user_id=actor) or exists(select from public.profiles where id=actor and school_id is not null) then
      raise exception 'This account already has a school link.';
    end if;
    app.institution:=trim(coalesce(p_input->>'name',''));
    app.district:=trim(coalesce(p_input->>'district',''));
    app.designation:=trim(coalesce(p_input->>'designation',''));
    app.code:=upper(trim(coalesce(p_input->>'code','')));
    if length(app.institution) not between 3 and 140 or length(app.district) not between 2 and 80
       or length(app.designation) not between 3 and 100 or app.code !~ '^[A-Z0-9][A-Z0-9/._-]{1,39}$' then
      raise exception 'Check the institution, district, official code and position.';
    end if;
    if (select count(*) from school_access.applications where applicant=actor and created>now()-interval '1 day')>=3 then
      raise exception 'Please wait before submitting another application.';
    end if;
    insert into school_access.applications(applicant,email,institution,district,designation,code)
      values(actor,mail,app.institution,app.district,app.designation,app.code);
  elsif p_action='withdraw' then
    update school_access.applications set decision='withdrawn',decided=clock_timestamp() where applicant=actor and id=target and decision is null;
    if not found then raise exception 'Application unavailable.'; end if;
  elsif p_action in ('approve','decline') and verifier then
    select * into app from school_access.applications where id=target and applicant<>actor and decision is null for update;
    if not found or length(note) not between 10 and 400 then raise exception 'Check the application and give a verification reason.'; end if;
    if p_action='approve' then
      perform 1 from public.profiles p join auth.users u on u.id=p.id
        where p.id=app.applicant and lower(trim(u.email))=app.email and u.email_confirmed_at is not null
        and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and p.school_id is null for update of p;
      if not found or p_input->>'checked' is distinct from 'true' or exists(select from public.school_memberships where user_id=app.applicant) then
        raise exception 'Confirm an independent check of the school and applicant before approving.';
      end if;
      if exists(select from public.schools where lower(trim(name))=lower(app.institution)) then
        raise exception 'This school already exists. Check its administrator before proceeding.';
      end if;
      insert into public.schools(name,location,email) values(app.institution,app.district,app.email) returning id into school_id_;
      insert into public.school_memberships(user_id,school_id,role) values(app.applicant,school_id_,'owner');
      update public.profiles set school_id=school_id_,school_name=app.institution,school_location=app.district where id=app.applicant;
    end if;
    update school_access.applications set decision=case when p_action='approve' then 'approved' else 'declined' end,
      reviewer=actor,reason=note,decided=clock_timestamp(),school=case when p_action='approve' then school_id_ end where id=target;
  elsif p_action='invite' and access_role in ('owner','admin') then
    if jsonb_typeof(batch) is distinct from 'array' or jsonb_array_length(batch) not between 1 and 100 then raise exception 'Choose 1 to 100 invitations.'; end if;
    select student_limit into capacity from public.schools where id=school_id_ for update;
    update school_access.invitations set ended=now(),outcome='expired' where school=school_id_ and ended is null and member is null and expires<=now();
    select (select count(*) from public.school_memberships where school_id=school_id_ and role='student')+
      (select count(*) from school_access.invitations where school=school_id_ and role='student' and member is null and ended is null) into used;
    if (select count(*) from school_access.invitations where school=school_id_ and ended is null and role='teacher')+
       (select count(*) from jsonb_array_elements(batch) row_ where row_->>'role'='teacher')>100 then raise exception 'Supervisor limit reached.'; end if;
    for item in select value from jsonb_array_elements(batch) loop
      idx:=idx+1;
      kind:=coalesce(item->>'role','');
      address:=lower(trim(coalesce(item->>'email','')));
      reg:=upper(trim(coalesce(item->>'registration','')));
      group_name:=trim(coalesce(item->>'cohort',''));
      if kind not in ('teacher','student') or address=mail or length(address)>254 or address !~ '^[^[:space:]@,;<>]+@[^[:space:]@,;<>]+\.[^[:space:]@,;<>]+$'
        or group_name ~ '[[:cntrl:]]' or length(group_name)>60 then raise exception 'Check email or cohort on row %.',idx; end if;
      if kind='student' then
        if reg !~ '^[A-Z0-9][A-Z0-9/._-]{2,59}$' or group_name='' then raise exception 'Check HTIN and cohort on row %.',idx; end if;
        used:=used+1;
        if used>capacity then raise exception 'Student limit exceeded. Pending invitations also reserve places.'; end if;
        if exists(select from public.school_memberships m join public.profiles p on p.id=m.user_id where m.school_id=school_id_ and m.role='student' and upper(trim(p.htin))=reg) then
          raise exception 'Registration number already in use on row %.',idx;
        end if;
      end if;
      insert into school_access.invitations(school,issuer,email,role,registration,cohort)
        values(school_id_,actor,address,kind,case when kind='student' then reg end,case when kind='student' then group_name end);
    end loop;
  elsif p_action in ('accept','reject','revoke','leave') then
    select * into invite from school_access.invitations where id=target and ended is null for update;
    if not found then raise exception 'Invitation unavailable.'; end if;
    if p_action in ('accept','reject') then
      if invite.email<>mail or invite.expires<=now() or invite.member is not null then raise exception 'Invitation unavailable.'; end if;
      if p_action='reject' then
        update school_access.invitations set ended=now(),ended_by=actor,outcome='declined' where id=target;
      else
        if exists(select from public.school_memberships where user_id=actor) or exists(select from public.profiles where id=actor and school_id is not null) then
          raise exception 'This account is already linked to a school.';
        end if;
        perform 1 from public.school_memberships where school_id=invite.school and user_id=invite.issuer and role in ('owner','admin') for share;
        if not found then raise exception 'Ask your school for a new invitation.'; end if;
        select name,student_limit into school_name_,capacity from public.schools where id=invite.school for update;
        if invite.role='student' and (select count(*) from public.school_memberships where school_id=invite.school and role='student')>=capacity then
          raise exception 'Your school has reached its candidate limit.';
        end if;
        update school_access.applications set decision='withdrawn',decided=now() where applicant=actor and decision is null;
        insert into public.school_memberships(school_id,user_id,role,cohort) values(invite.school,actor,invite.role,invite.cohort);
        update school_access.invitations set accepted=now(),member=actor where id=target;
        update public.profiles set school_id=invite.school,school_name=school_name_,
          school_location=(select location from public.schools where id=invite.school),htin=coalesce(invite.registration,htin) where id=actor;
      end if;
    else
      if not ((p_action='leave' and invite.member is not distinct from actor) or
              (p_action='revoke' and school_id_ is not distinct from invite.school and coalesce(access_role,'') in ('owner','admin'))) then
        raise exception 'School administrator access required.';
      end if;
      if p_action='revoke' and (p_input->>'active')::boolean is distinct from (invite.member is not null) then raise exception 'Roster changed. Refresh before continuing.'; end if;
      if invite.member is not null then
        -- Only the active link ends. The historical invitation and submissions remain.
        delete from public.school_memberships where school_id=invite.school and user_id=invite.member and role=invite.role;
        if not found then raise exception 'Membership changed. Ask the verifier for assistance.'; end if;
        update public.profiles set school_id=null,school_name=null,school_location=null where id=invite.member and school_id=invite.school;
      end if;
      update school_access.invitations set ended=clock_timestamp(),ended_by=actor,
        outcome=case when p_action='leave' then 'left' when invite.member is null then 'cancelled' else 'revoked' end where id=target;
    end if;
  else raise exception 'School action unavailable.';
  end if;
  return 'true';
exception when unique_violation then
  raise exception 'Duplicate application, school code, invitation or HTIN. Check the register and try again.';
end $$;
revoke all on function school_access.manage(text,jsonb) from public,anon;
grant execute on function school_access.manage(text,jsonb) to authenticated;
create function public.school_access(p_action text,p_input jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$
  select school_access.manage(p_action,p_input)
$$;
revoke all on function public.school_access(text,jsonb) from public,anon;
grant execute on function public.school_access(text,jsonb) to authenticated;
