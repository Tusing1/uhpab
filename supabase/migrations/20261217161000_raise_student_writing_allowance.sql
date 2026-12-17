-- Keep today's usage and the ten-second reservation interval.
alter table public.student_writing_usage
  drop constraint student_writing_usage_attempts_check,
  add constraint student_writing_usage_attempts_check check (attempts between 1 and 100);

create or replace function public.student_writing_allowance(p_student uuid, p_reserve boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Africa/Kampala')::date;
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
  select attempts,last_attempt into used,last_call from public.student_writing_usage
    where usage_day=today and student_id=p_student;
  used := coalesce(used,0);
  if used >= 100 then reason := 'daily_limit';
  elsif (select sum(attempts) from public.student_writing_usage where usage_day=today) >= 1000 then reason := 'shared_limit';
  elsif p_reserve and last_call > clock_timestamp()-interval '10 seconds' then reason := 'wait';
  elsif p_reserve then
    used := used + 1;
    insert into public.student_writing_usage values(p_student,today,used,clock_timestamp())
      on conflict(usage_day,student_id) do update set attempts=excluded.attempts,last_attempt=excluded.last_attempt;
  end if;
  return jsonb_build_object('code',reason,'remaining',100-used,'limit',100,'day',today);
end;
$$;
revoke all on function public.student_writing_allowance(uuid,boolean) from public,anon,authenticated;
grant execute on function public.student_writing_allowance(uuid,boolean) to service_role;
