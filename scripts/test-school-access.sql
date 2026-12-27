-- Disposable integration check; no login or mail required.
begin;
set local statement_timeout='25s';
set local lock_timeout='3s';
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
select ('41500000-0000-4000-8000-00000000000'||i)::uuid,'school415-'||i||'@example.invalid',
  case when i<>6 then now() end, jsonb_build_object('name','Synthetic account '||i)
from generate_series(1,6) i;
insert into school_access.verifiers(user_id) values('41500000-0000-4000-8000-000000000001'),('41500000-0000-4000-8000-000000000002');
set local role authenticated;
do $test$
declare
  admin constant text:='41500000-0000-4000-8000-000000000001';
  verifier constant text:='41500000-0000-4000-8000-000000000002';
  teacher constant text:='41500000-0000-4000-8000-000000000003';
  student constant text:='41500000-0000-4000-8000-000000000004';
  other_ constant text:='41500000-0000-4000-8000-000000000005';
  app jsonb;
  decision jsonb;
  batch jsonb:='{"rows":[{"role":"teacher","email":"school415-3@example.invalid"},{"role":"student","email":"school415-4@example.invalid","registration":"DN/0415/004","cohort":"DN 2026"},{"role":"student","email":"school415-5@example.invalid","registration":"DN/0415/005","cohort":"DN 2026"}]}';
  roster jsonb;
  inv jsonb;
  school_ uuid;
  proj uuid;
  row_ jsonb;
  assigned uuid;
  v jsonb;
begin
  perform set_config('request.jwt.claim.sub',admin,true);
  perform public.school_access('apply','{"name":"SYNTHETIC 41.5 ROLLBACK COLLEGE","code":"ZZ-TEST-415","district":"Kampala","designation":"Test coordinator"}');
  app:=public.school_access('status')->'application';
  decision:=jsonb_build_object('id',app->>'id','checked',true,'reason','Fictional rollback test only.');
  begin
    perform public.school_access('approve',decision);
    raise exception 'self approval allowed';
  exception when raise_exception then if sqlerrm not like 'Check the application%' then raise;end if;end;
  perform set_config('request.jwt.claim.sub',other_,true);
  begin
    perform public.school_access('approve',decision);
    raise exception 'unverified approval allowed';
  exception when raise_exception then if sqlerrm not like 'School action unavailable%' then raise;end if;end;
  perform set_config('request.jwt.claim.sub',verifier,true);
  perform public.school_access('approve',decision);
  perform set_config('request.jwt.claim.sub',admin,true);
  if public.school_access('status')->>'role' is distinct from 'owner' then raise exception 'not owner'; end if;
  begin
    perform public.school_access('invite',jsonb_set(batch,'{rows,2,registration}','"dn/0415/004"'));
    raise exception 'accepted repeated HTIN';
  exception when raise_exception then if sqlerrm not like 'Duplicate%' then raise;end if;end;
  if jsonb_array_length(public.school_access('status')->'roster')<>0 then raise exception 'partial import'; end if;
  perform public.school_access('invite',batch);
  roster:=public.school_access('status')->'roster';
  if jsonb_array_length(roster)<>3 then raise exception 'wrong batch size';end if;
  select value into inv from jsonb_array_elements(roster) where value->>'role'='teacher';
  perform set_config('request.jwt.claim.sub',other_,true);
  begin
    perform public.school_access('accept',inv);
    raise exception 'wrong recipient joined';
  exception when raise_exception then if sqlerrm not like 'Invitation unavailable%' then raise;end if;end;
  perform set_config('request.jwt.claim.sub',teacher,true);
  perform public.school_access('accept',public.school_access('status')#>'{offers,0}');
  begin
    perform public.school_access('invite',batch);
    raise exception 'teacher invited users';
  exception when raise_exception then if sqlerrm not like 'School action unavailable%' then raise;end if;end;
  perform set_config('request.jwt.claim.sub',student,true);
  perform public.school_access('accept',public.school_access('status')#>'{offers,0}');
  select school_id into school_ from public.profiles where id=student::uuid and htin='DN/0415/004';
  if school_ is null or public.school_access('status')->'roster'<>'[]'::jsonb then raise exception 'registration or roster check failed';end if;
  begin
    update public.profiles set htin='FORGED' where id=student::uuid;
    raise exception 'registered HTIN was editable';
  exception when raise_exception then if sqlerrm not like 'Ask your school%' then raise;end if;end;
  insert into public.projects(user_id,school_id,type,title,chapters)
    values(student::uuid,school_,'report','SIMULATED 41.5 hand hygiene onboarding','{"chapter1":{"statementOfProblem":"<p>Simulated hand hygiene paragraph.</p>"}}') returning id into proj;
  perform set_config('request.jwt.claim.sub',teacher,true);
  if exists(select from public.projects where id=proj) then raise exception 'teacher saw unrequested project';end if;
  perform set_config('request.jwt.claim.sub',student,true);
  perform public.school_reviews('request',jsonb_build_object('project',proj));
  perform set_config('request.jwt.claim.sub',admin,true);
  row_:=public.school_reviews('workspace')#>'{register,0}';
  if row_->>'registration' is distinct from 'DN/0415/004' or exists(select from public.projects where id=proj) then raise exception 'wrong register access';end if;
  assigned:=(public.school_reviews('assign',jsonb_build_object('project',proj,'supervisor',teacher,'deadline',current_date+5,'requested',row_->>'requested'))#>>'{}')::uuid;
  perform set_config('request.jwt.claim.sub',student,true);
  v:=public.manuscript_review('preview',assigned);
  perform public.manuscript_review('submit',assigned,jsonb_build_object('version',0,'activity',0,'saved',v->>'saved'));
  perform set_config('request.jwt.claim.sub',teacher,true);
  if public.manuscript_review('read',assigned)#>>'{body,chapter1.statementOfProblem,0}' is distinct from 'Simulated hand hygiene paragraph.' then raise exception 'review not visible';end if;
  perform set_config('request.jwt.claim.sub',admin,true);
  perform public.school_access('revoke',jsonb_build_object('id',inv->>'id','active',true));
  perform set_config('request.jwt.claim.sub',teacher,true);
  if public.school_access('status')->>'role' is not null or public.manuscript_review('list')<>'[]'::jsonb then raise exception 'teacher still active';end if;
  perform set_config('request.jwt.claim.sub',student,true);
  perform public.school_access('leave',public.school_access('status')#>'{offers,0}');
  if not exists(select from public.projects where id=proj) or public.manuscript_review('read',assigned)->>'latest' is distinct from '1' then raise exception 'student work lost';end if;
  perform set_config('request.jwt.claim.sub','41500000-0000-4000-8000-000000000006',true);
  begin
    perform public.school_access('status');
    raise exception 'unconfirmed account accepted';
  exception when raise_exception then if sqlerrm not like 'Confirm your sign-in%' then raise;end if;end;
end $test$;
reset role;
update school_access.invitations set expires=now()-interval '1 day' where email='school415-5@example.invalid' and issuer='41500000-0000-4000-8000-000000000001';
set local role authenticated;
do $test$
begin
  perform set_config('request.jwt.claim.sub','41500000-0000-4000-8000-000000000005',true);
  if public.school_access('status')->'offers'<>'[]'::jsonb then raise exception 'expired invitation visible';end if;
end $test$;
select 'PASS' as onboarding, 'approved, invited, accepted, submitted, revoked, archive preserved' as outcome;
rollback;
