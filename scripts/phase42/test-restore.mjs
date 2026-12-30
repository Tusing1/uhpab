// Disposable PostgreSQL 17 only. Never accept a database URL, dump or real attachment.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const migrations = resolve(here, '../../supabase/migrations');
const read = path => readFileSync(join(here, path), 'utf8');
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  /^(path|systemroot|temp|tmp|comspec|windir|lang|ld_library_path)$/i.test(key)));
env.PGPASSWORD = randomBytes(32).toString('hex');
env.PGCONNECT_TIMEOUT = '4';
const port = String(randomInt(50000, 60000));
const connection = ['-h','127.0.0.1','-p',port,'-U','postgres','-w'];
function run(tool, args, input) {
  const { error, status, stderr, stdout } = spawnSync(join(process.argv[2] || process.env.PG_BIN || '', tool), args, {
    env, input, encoding: 'utf8', windowsHide: true, timeout: 60000, stdio: tool === 'pg_ctl' ? 'ignore' : 'pipe'
  });
  if (error) throw error;
  if (status !== 0) throw new Error(tool + ': ' + (stderr || stdout || 'command failed'));
  return stdout?.replaceAll('\r\n','\n').trim();
}
const sql = (database, query) => run('psql', [...connection, '-XqAt', '-d',database,'-v','ON_ERROR_STOP=1'],query);
const source = query => sql('postgres',query);
const restored = query => sql('restored',query);
const [anna, bella, proposal, report, asset, review, school, tutor, assignment] =
  [1,2,3,4,5,6,7,8,9].map(i => '42010000-0000-4000-8000-00000000000'+i);
const signed = user => `set role authenticated; set request.jwt.claim.sub='${user}';`;
const file = Buffer.from('Synthetic recovery drill. No student or participant information.\n');
const digest = data => createHash('sha256').update(data).digest('hex');
const path = anna + '/' + asset + '/source.txt';
const candidate = read('pilot-permissions.sql');
const audit = read('check-permissions.sql');
const version = run('pg_dump',['--version']);
assert.match(version, /PostgreSQL\) 17\./);
const root = mkdtempSync(join(tmpdir(), 'uhpab-restore-'));
let startedServer = false;
const cluster = join(root,'pg');
const password = join(root,'pw');
const archive = join(root,'fixture.dump');
const attachment = join(root,'storage-backup.txt');
const target = join(root,'restored-file.txt');

function prepare() {
  source(read('fixture.sql'));
  const files = readdirSync(migrations).filter(f=>f.endsWith('.sql')).sort();
  for (const name of files) {
    source(readFileSync(join(migrations,name),'utf8'));
    if (name.endsWith('production_ready_workspace.sql')) {
      source(`grant select,insert,update,delete on all tables in schema public to anon,authenticated;`);
    }
  }
  source(`grant select,insert,update,delete on private_research_documents to anon,authenticated;
    grant execute on function public.is_school_staff(uuid) to anon,authenticated,service_role;`);
  console.log(version, files.length, 'app migrations loaded');
  const before = source(audit);
  assert.match(before,/tables with browser administration rights\|8/);
  assert.match(before,/helpers missing a fixed lookup path\|3/);
  assert.match(before,/unexpected guest table rights\|18/);
  assert.match(before,/guest privileged RPCs\|1/);
  // A role drift must roll back even the changes earlier in the same transaction.
  source('grant truncate on public.projects to anon;');
  assert.throws(()=>source(candidate),/Unexpected permissions/);
  assert.equal(source("select has_function_privilege('anon','public.is_school_staff(uuid)','execute')"),'t');
  source('revoke truncate on public.projects from anon;');
  source(candidate);
  source(candidate);
  assert.match(source(read('../test-school-access.sql')), /PASS/);
  source(`insert into auth.users(id,email,email_confirmed_at) values
      ('${anna}','a@example.invalid',now()),('${bella}','b@example.invalid',now()),
      ('${tutor}','tutor@example.invalid',now());
    insert into schools(id,name) values('${school}','Recovery drill');
    insert into school_memberships(school_id,user_id,role) values
      ('${school}','${anna}','student'),('${school}','${tutor}','teacher');
    update profiles set school_id='${school}' where id in ('${anna}','${tutor}');
    insert into storage.buckets(id) values('test-public');
    insert into storage.objects values ('test-public','logo');
    insert into public.messages values(1,1,false),(2,1,false);
    insert into public.conversation_members values('${anna}',1,1);
    insert into public.users(id) values ('${anna}');
    ${signed(anna)}
    insert into projects(id,user_id,title,type,chapters) values
      ('${proposal}','${anna}','Recovery proposal','proposal','{"chapter1":{"generalObjective":"Study plan"}}'),
      ('${report}','${anna}','Recovery report','report','{"_reportOrigin":{"proposalId":"${proposal}"},"chapter4":{"objectiveFindings":"Saved results"}}');
    insert into private_research_documents(id,user_id,storage_path,file_name,file_type,file_size,sha256,
      document_type,component,result,engine_version,keep_document)
      values ('${asset}','${anna}','${path}','source.txt','text/plain',${file.length},'${digest(file)}',
      'report','full','{}',1,true);
    insert into storage.objects values ('research-private','${path}');
    insert into document_assets(id,user_id,project_id,file_name,storage_path,sha256)
      values('${asset}','${anna}','${report}','source.txt','${path}','${digest(file)}');
    insert into review_results(id,user_id,project_id,document_asset_id,tool,engine_version,result)
      values('${review}','${anna}','${report}','${asset}','document-analysis','test','{"award":7,"total":8}');
    ${signed(bella)}
    insert into projects(user_id,title,type) values ('${bella}','Separate draft','proposal');
    reset role;
    update projects set school_id='${school}' where id='${report}';
    insert into manuscript_review.assignments(id,project_id,student_id,supervisor_id,school_id,student_label,supervisor_label)
      values ('${assignment}','${report}','${anna}','${tutor}','${school}','Student','Tutor');
    ${signed(anna)}
    select public.manuscript_review('submit','${assignment}',jsonb_build_object('version',0,'activity',0,
      'saved',public.manuscript_review('preview','${assignment}')->>'saved'));
    ${signed(tutor)}
    select public.manuscript_review('comment','${assignment}',
      '{"version":1,"activity":0,"section":"chapter4.objectiveFindings","paragraph":0,"excerpt":"Saved results","message":"Explain denominator."}');`);
  assert.equal(source(`set role service_role; select public.student_writing_allowance('${anna}',true)->>'code';`),'ok');
  assert.match(source('begin;\n'+read('../qa-tester-feedback.sql')+'\nrollback;'), /PASS: consent/);
  console.log('PASS: feedback submission, receipts, isolation, support and retention');
}

function check(db) {
  const auditRows = db(audit).split('\n');
  assert.equal(auditRows.length,7);
  for (const row of auditRows) assert.match(row,/\|0$/);
  const a = q=>db(signed(anna)+q);
  const b = q=>db(signed(bella)+q);
  assert.equal(a('select count(*) from projects;'),'2');
  assert.equal(b('select title from projects;'),'Separate draft');
  assert.equal(b(`update projects set title='Not allowed' where id='${report}' returning id;`),'');
  assert.equal(a('select name from schools;'),'Recovery drill');
  assert.equal(b('select count(*) from schools;'),'0');
  const timeline = `select public.manuscript_review('read','${assignment}');`;
  const submitted = JSON.parse(a(timeline));
  assert.equal(submitted.latest,1);
  assert.equal(submitted.events[0].message,'Explain denominator.');
  assert.equal(submitted.body['chapter4.objectiveFindings'][0],'Saved results');
  assert.deepEqual(JSON.parse(db(signed(tutor)+timeline)),submitted);
  assert.equal(db(signed(tutor)+'select count(*) from projects;'),'0');
  assert.throws(()=>b(timeline),/Review unavailable/);
  assert.equal(b('select count(*) from review_results; select count(*) from document_assets; select count(*) from private_research_documents;'),'0\n0\n0');
  assert.equal(b('select name from storage.objects;'),'logo');
  assert.equal(db('set role anon; select name from storage.objects; select count(*) from private_research_documents;'),'logo\n0');
  assert.throws(()=>db('set role anon; select * from projects;'),/permission denied/);
  assert.throws(()=>db(`set role anon; select public.is_school_staff('${school}');`),/permission denied/);
  assert.throws(()=>a(`select public.student_writing_allowance('${anna}',true);`),/permission denied/);
  assert.equal(db(`set role service_role; select public.student_writing_allowance('${anna}',false)->>'remaining';`),'99');
  assert.equal(db(`select count(*) from pg_class where relnamespace='public'::regnamespace and relkind='r'
    and (has_table_privilege('anon',oid,'TRUNCATE,TRIGGER,REFERENCES') or
         has_table_privilege('authenticated',oid,'TRUNCATE,TRIGGER,REFERENCES'));`),'0');
  assert.equal(db(`update public.users set updated_at=null returning updated_at is not null;
    select public.get_unread_message_count('${anna}',1);`),'t\n1');
  assert.equal(a(`select p.chapters#>>'{chapter1,generalObjective}', r.chapters#>>'{chapter4,objectiveFindings}',
    v.result->>'award',v.result->>'total',d.sha256,d.file_size from projects r
    join projects p on p.id=(r.chapters#>>'{_reportOrigin,proposalId}')::uuid
    join review_results v on v.project_id=r.id
    join document_assets f on f.id=v.document_asset_id and f.project_id=r.id
    join private_research_documents d on d.storage_path=f.storage_path and d.sha256=f.sha256
    join storage.objects o on o.name=d.storage_path and o.bucket_id='research-private'
    where v.id='${review}' and p.id='${proposal}' and r.id='${report}' and o.name='${path}';`),
    'Study plan|Saved results|7|8|'+digest(file)+'|'+file.length);
  assert.equal(a(`begin; update projects set title='Save check',updated_at='2000-01-01'
    where id='${report}' returning updated_at>'2000-01-01'; rollback;`),'t');
}

function restore() {
  writeFileSync(attachment,file);
  run('pg_dump',[...connection,'-d','postgres','-Fc','-f',archive]);
  const dbHash = digest(readFileSync(archive));
  source(`update projects set title='Later change' where id='${report}'; create database restored template template0;`);
  const started = performance.now();
  const verify = (name,hash)=>assert.equal(digest(readFileSync(name)),hash,'Backup integrity mismatch');
  verify(archive,dbHash);
  run('pg_restore',[...connection,'--single-transaction','--exit-on-error','-d','restored',archive]);
  const expected = restored(signed(anna)+`select sha256 from private_research_documents where id='${asset}';`);
  assert.throws(()=>verify(target,expected),/ENOENT/);
  writeFileSync(target, file.subarray(0,10));
  assert.throws(()=>verify(target,expected),/Backup integrity mismatch/);
  copyFileSync(attachment,target);
  verify(target,expected);
  assert.equal(restored(signed(anna)+`select title from projects where id='${report}';`),'Recovery report');
  check(restored);
  assert.match(restored(read('../test-school-access.sql')),/PASS/);
  console.log('PASS: database and separate attachment restored and checked in',Math.round(performance.now()-started),'ms');
}

try {
  writeFileSync(password,env.PGPASSWORD+'\n',{mode:0o600,flag:'wx'});
  run('initdb',['-D',cluster,'-U','postgres','--auth=scram-sha-256','--pwfile='+password,'--no-locale','-E','UTF8']);
  unlinkSync(password);
  run('pg_ctl',['-D',cluster,'-l',join(root,'server.log'),'-o','-p '+port+' -h 127.0.0.1','-w','start']);
  startedServer = true;
  try {
    assert.equal(source('show server_version_num;').slice(0,2),'17');
    prepare();
    check(source);
    restore();
  } finally {
    run('pg_ctl',['-D',cluster,'-w','-m','fast','stop']);
    startedServer = false;
  }
} finally {
  if (resolve(dirname(root)) === resolve(tmpdir()) && !startedServer && !existsSync(join(cluster,'postmaster.pid'))) {
    rmSync(root,{recursive:true,force:true,maxRetries:3});
  }
}
