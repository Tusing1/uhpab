-- Local PostgreSQL only: minimum managed schemas and legacy objects not in the migrations.
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create schema storage;
grant usage on schema auth, storage to anon, authenticated, service_role;
create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz,
  raw_user_meta_data jsonb default '{}', banned_until timestamptz, deleted_at timestamptz,
  is_anonymous boolean default false, created_at timestamptz default clock_timestamp());
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
create function auth.role() returns text language sql stable as $$ select current_user::text $$;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(bucket_id text references storage.buckets, name text, primary key(bucket_id,name));
alter table storage.objects enable row level security;
grant select on storage.objects to anon,authenticated;
grant insert on storage.objects to authenticated;
create policy test_public_read on storage.objects for select using (bucket_id='test-public');

create table public.messages(id bigint,conversation_id bigint,is_deleted boolean);
create table public.conversation_members(user_id uuid,conversation_id bigint,last_read_message_id bigint);
create table public.users(id uuid,updated_at timestamptz);
create table public.user_auth_providers(id uuid);
create table public.conversations(id bigint);
create table public.files(id bigint);
create table public.presence(id bigint);
create table public.message_reactions(id bigint);
grant all on all tables in schema public to anon,authenticated;
do $$ declare t regclass; begin
  for t in select oid from pg_class where relnamespace='public'::regnamespace and relkind='r' loop
    execute format('alter table %s enable row level security', t);
  end loop;
end $$;
create function public.update_updated_at_column() returns trigger language plpgsql
  as $$ begin new.updated_at=now(); return new; end $$;
create trigger test_timestamp before update on public.users for each row execute function public.update_updated_at_column();
create function public.get_unread_message_count(p_user_id uuid,p_conversation_id bigint) returns integer
  language plpgsql as $$
declare last_read_id bigint;
begin
  select last_read_message_id into last_read_id from conversation_members
    where user_id=p_user_id and conversation_id=p_conversation_id;
  return (select count(*) from messages where conversation_id=p_conversation_id and not is_deleted
    and (last_read_id is null or id>last_read_id));
end $$;
