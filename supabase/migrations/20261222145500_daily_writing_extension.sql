-- Keep today's usage and the ten-second reservation interval.
alter table public.student_writing_usage
  add column extra_attempts smallint not null default 0 check (extra_attempts between 0 and 60),
  drop constraint student_writing_usage_attempts_check,
  add constraint student_writing_usage_attempts_check check (attempts between 1 and 100 + extra_attempts);

create or replace function public.student_writing_allowance(p_student uuid, p_reserve boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Africa/Kampala')::date;
  student_limit integer;
  used integer;
  last_call timestamptz;
  reason text := 'ok';
begin
  if not exists(select 1 from public.profiles p join auth.users u on u.id=p.id
      where p.id=p_student and p.role::text in ('student','free','premium')
      and u.email_confirmed_at is not null and not u.is_anonymous
      and (u.banned_until is null or u.banned_until < now())) then
    return jsonb_build_object('code','student_required');
  end if;
  if p_reserve then perform pg_advisory_xact_lock(260127, 20261216); end if;
  select attempts,last_attempt,100+extra_attempts into used,last_call,student_limit from public.student_writing_usage
    where usage_day=today and student_id=p_student;
  used := coalesce(used,0);
  student_limit := coalesce(student_limit,100);
  if used >= student_limit then reason := 'daily_limit';
  elsif (select sum(attempts) from public.student_writing_usage where usage_day=today) >= 1000 then reason := 'shared_limit';
  elsif p_reserve and last_call > clock_timestamp()-interval '10 seconds' then reason := 'wait';
  elsif p_reserve then
    used := used + 1;
    update public.student_writing_usage set attempts=used,last_attempt=clock_timestamp()
      where usage_day=today and student_id=p_student;
    if not found then
      insert into public.student_writing_usage(student_id,usage_day,attempts,last_attempt) values(p_student,today,used,clock_timestamp());
    end if;
  end if;
  return jsonb_build_object('code',reason,'remaining',student_limit-used,'limit',student_limit,'day',today);
end;
$$;
revoke all on function public.student_writing_allowance(uuid,boolean) from public,anon,authenticated;
grant execute on function public.student_writing_allowance(uuid,boolean) to service_role;
