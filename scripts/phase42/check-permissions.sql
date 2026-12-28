-- Read only. Returns counts from the catalog, never application data.
with tables as (
  select c.oid, c.relname, c.relrowsecurity
  from pg_catalog.pg_class c
  where c.relnamespace='public'::regnamespace and c.relkind in ('r','p')
), checks as (
  select 'tables without row security' as item, count(*) as outstanding
    from tables where not relrowsecurity
  union all
  select 'tables with browser administration rights', count(*) from tables
    where has_table_privilege('anon',oid,'truncate,trigger,references')
       or has_table_privilege('authenticated',oid,'truncate,trigger,references')
  union all
  select 'unexpected guest table rights', count(*) from tables
    where has_table_privilege('anon',oid,'insert,update,delete')
       or (relname <> 'private_research_documents' and has_table_privilege('anon',oid,'select'))
  union all
  select 'guest policies permitting private document reads', count(*) from pg_catalog.pg_policies
    where schemaname='public' and tablename='private_research_documents'
      and permissive='PERMISSIVE' and cmd in ('ALL','SELECT') and roles && array['anon','public']::name[]
  union all
  -- Trigger handlers require a trigger context; check ordinary RPCs here.
  select 'guest privileged RPCs', count(*) from pg_catalog.pg_proc
    where pronamespace='public'::regnamespace and prosecdef and has_function_privilege('anon',oid,'execute')
      and prorettype not in ('trigger'::regtype,'event_trigger'::regtype)
  union all
  select 'helpers missing a fixed lookup path', count(*) from pg_catalog.pg_proc
    where oid in ('public.touch_updated_at()'::regprocedure,
      'public.update_updated_at_column()'::regprocedure,
      'public.get_unread_message_count(uuid,bigint)'::regprocedure)
    and not exists (select 1 from unnest(proconfig) as cfg(value) where value like 'search_path=%')
  union all
  select 'writing reservation callable by browser or unavailable to server',
    (has_function_privilege('anon','public.student_writing_allowance(uuid,boolean)','execute')
     or has_function_privilege('authenticated','public.student_writing_allowance(uuid,boolean)','execute')
     or not has_function_privilege('service_role','public.student_writing_allowance(uuid,boolean)','execute'))::int
)
select item,outstanding from checks order by item;
