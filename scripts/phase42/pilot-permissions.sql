-- Reviewed candidate only. Not an automatic migration. Test on a disposable restore first.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '15s';
set local search_path = pg_catalog, pg_temp;

-- Only the legacy messaging helper uses unqualified application tables.
do $check$
begin
  if has_schema_privilege('anon','public','create')
    or has_schema_privilege('authenticated','public','create')
    or pg_has_role('authenticated','anon','member')
    or exists (select 1 from pg_proc where oid in (
      'public.touch_updated_at()'::regprocedure,
      'public.update_updated_at_column()'::regprocedure,
      'public.get_unread_message_count(uuid,bigint)'::regprocedure
    ) and prosecdef)
    or not has_function_privilege('authenticated','public.is_school_staff(uuid)','execute')
    or not has_function_privilege('service_role','public.is_school_staff(uuid)','execute')
    or not exists (select from pg_policies where schemaname='public'
      and tablename='schools' and policyname='schools_select_members' and cmd='SELECT'
      and roles in (array['public']::name[], array['authenticated']::name[]))
  then raise exception 'Review role or function changes before applying pilot permissions'; end if;
end $check$;

alter function public.touch_updated_at() set search_path = pg_catalog, pg_temp;
alter function public.update_updated_at_column() set search_path = pg_catalog, pg_temp;
alter function public.get_unread_message_count(uuid,bigint) set search_path = pg_catalog, public, pg_temp;

-- Membership is a signed-in check. Keep the existing predicate and service access.
alter policy schools_select_members on public.schools to authenticated;
revoke execute on function public.is_school_staff(uuid) from public, anon;
grant execute on function public.is_school_staff(uuid) to authenticated, service_role;

revoke truncate, references, trigger on
  public.conversation_members, public.conversations, public.files, public.message_reactions,
  public.messages, public.presence, public.user_auth_providers, public.users
from anon, authenticated;

-- Guest access is not used by the student app. Do not change signed-in DML.
-- Keep private_research_documents SELECT for the restrictive storage.objects policy:
-- it has an owner-only authenticated policy and no guest row policy.
revoke select, insert, update, delete on
  public.assignments, public.conversation_members, public.conversations, public.document_assets,
  public.files, public.message_reactions, public.messages, public.presence, public.profiles,
  public.projects, public.review_results, public.school_memberships, public.schools,
  public.submissions, public.subscriptions, public.user_auth_providers, public.users
from anon;
revoke insert, update, delete on public.private_research_documents from anon;

do $check$
begin
  if has_function_privilege('anon','public.is_school_staff(uuid)','execute')
    or exists (select from pg_class c where c.relnamespace='public'::regnamespace
      and c.relkind in ('r','p') and (
        not c.relrowsecurity
        or has_table_privilege('anon', c.oid, 'insert,update,delete,truncate,references,trigger')
        or has_table_privilege('authenticated', c.oid, 'truncate,references,trigger')
        or (c.relname <> 'private_research_documents' and has_table_privilege('anon', c.oid, 'select'))
      ))
    or exists (select from pg_policies where schemaname='public'
      and tablename='private_research_documents' and permissive='PERMISSIVE'
      and cmd in ('ALL','SELECT') and roles && array['anon','public']::name[])
  then raise exception 'Unexpected permissions or row policies; review before proceeding'; end if;
end $check$;
commit;
