import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes, randomInt } from 'node:crypto';
import assert from 'node:assert/strict';

const dir = mkdtempSync(join(tmpdir(), 'review-test-'));
const port = String(randomInt(50000, 60000));
const env = { ...process.env, PGPASSWORD: randomBytes(32).toString('hex') };
function run(tool,args,input) {
  const proc = spawnSync(join(process.env.PG_BIN || '', tool),args,{input,encoding:'utf8',env,windowsHide:true,
    stdio:tool==='pg_ctl'?'ignore':'pipe'});
  if (proc.status !== 0) throw Error(proc.stderr || proc.error || proc.stdout);
  return proc.stdout?.trim();
}
const sql = text => run('psql',['-XqAt','-h','127.0.0.1','-U','postgres','-p',port,'-d','postgres','-v','ON_ERROR_STOP=1'],text);
const [student,supervisor,other,school,project,id] = [1,2,3,4,5,6].map(i=>'10000000-0000-4000-b000-00000000000'+i);
const quoted = v => "'" + JSON.stringify(v).replaceAll("'","''") + "'";
const session = who => "set role authenticated; set request.jwt.claim.sub='"+who+"';";
const rpc = (who,action,input={})=>JSON.parse(sql(session(who)+" select public.manuscript_review('"+action+"','"+id+"',"+quoted(input)+");"));
const current = () => rpc(student,'read');
const post = (who,action,data={})=>{
  const {latest,activity} = current();
  return rpc(who,action,{version:latest,activity,...data});
};
const preview = () => rpc(student,'preview');
const submit = () => post(student,'submit',{saved:preview().saved,message:'Updated problem statement'});
const update = () => sql("update projects set chapters=jsonb_set(chapters,'{chapter1,statementOfProblem}',"+quoted('<p>Corrected wording.</p>')+"),updated_at=now();");
const initial = {chapter1:{statementOfProblem:'<p>Hand washing &amp; care.</p><p>Old wording.</p>',_history:'SECRET'},_rows:'SECRET',chapter5:{conclusions:'<img src="SECRET">'}};

const passwordFile = dir + '.pw';
writeFileSync(passwordFile,env.PGPASSWORD+'\n',{mode:0o600,flag:'wx'});
try {
  run('initdb',['-D',dir,'-U','postgres','--auth=scram-sha-256','--pwfile='+passwordFile,'--no-locale','-E','UTF8']);
} finally { unlinkSync(passwordFile); }
run('pg_ctl',['-D',dir,'-l',join(dir,'server.log'),'-o','-p '+port+' -h 127.0.0.1','-w','start']);
try {
  sql("create role authenticated; create role anon; create schema auth; create function auth.uid() returns uuid language sql as $$select current_setting('request.jwt.claim.sub',true)::uuid$$; create table profiles(id uuid primary key,school_id uuid); create table projects(id uuid primary key,user_id uuid,school_id uuid,title text,type text,chapters jsonb,updated_at timestamptz default now());");
  sql(readFileSync(new URL('../supabase/migrations/20261227120000_manuscript_review.sql',import.meta.url),'utf8'));
  sql("insert into profiles select unnest(array['"+student+"','"+supervisor+"','"+other+"']::uuid[]),'"+school+"'; insert into projects values('"+project+"','"+student+"','"+school+"','Hand hygiene','report',"+quoted(initial)+"); insert into manuscript_review.assignments(id,project_id,student_id,supervisor_id,school_id,student_label,supervisor_label) values('"+[id,project,student,supervisor,school].join("','")+"','Student','Tutor');");
  assert.throws(()=>sql("set role anon; select public.manuscript_review('list');"),/permission denied/);
  assert.throws(()=>sql(session(student)+"select * from manuscript_review.copies;"),/permission denied/);
  assert.deepEqual(rpc(supervisor,'list'),[]);
  assert.deepEqual(rpc(other,'list'),[]);
  assert.throws(()=>rpc(other,'read'),/unavailable/);
  assert.throws(()=>rpc(supervisor,'read'),/unavailable/);
  assert.deepEqual(preview().body,{'chapter1.statementOfProblem':['Hand washing & care.','Old wording.']});
  assert.throws(()=>post(student,'submit',{saved:'2000-01-01'}),/draft changed/);
  assert.equal(submit(),1);
  assert.throws(submit,/Save a change/);
  assert.throws(()=>rpc(supervisor,'preview'),/unavailable/);
  assert.throws(()=>post(supervisor,'submit'),/unavailable/);
  const note = {section:'chapter1.statementOfProblem',paragraph:1,excerpt:'Old wording.',message:'Specify the local gap.'};
  assert.throws(()=>post(student,'comment',note),/unavailable/);
  assert.throws(()=>post(supervisor,'comment',{...note,paragraph:-1}),/paragraph/);
  assert.throws(()=>post(supervisor,'comment',{...note,excerpt:'invented'}),/paragraph/);
  post(supervisor,'comment',note);
  assert.throws(()=>rpc(supervisor,'comment',{...note,version:1,activity:0}),/changed/);
  assert.equal(rpc(student,'list')[0].open,1);
  const thread = {parent:current().events[0].id,message:'Clarified the local gap.'};
  post(student,'reply',thread);
  assert.throws(()=>post(student,'resolve',thread),/unavailable/);
  assert.throws(()=>post(student,'addressed',thread),/revised section/);
  update();
  assert.equal(rpc(supervisor,'read').body[note.section][1],note.excerpt);
  assert.equal(submit(),2);
  post(student,'addressed',thread);
  assert.equal(rpc(supervisor,'read').body[note.section][0],'Corrected wording.');
  assert.equal(rpc(supervisor,'read',{version:1}).body[note.section][1],note.excerpt);
  assert.throws(()=>rpc(supervisor,'resolve',{...thread,version:1,activity:current().activity}),/changed/);
  post(supervisor,'resolve',thread);
  assert.equal(rpc(student,'list')[0].open,0);
  post(supervisor,'reopen',thread);
  assert.throws(()=>post(student,'addressed',thread),/revised section/);
  assert.equal(current().events.length,5);
  sql("update profiles set school_id=null where id='"+supervisor+"';");
  assert.throws(()=>rpc(supervisor,'read'),/unavailable/);
  sql("update profiles set school_id='"+school+"'; update manuscript_review.assignments set closed_at=now();");
  assert.deepEqual(rpc(supervisor,'list'),[]);
  assert.throws(()=>rpc(supervisor,'read'),/unavailable/);
  assert.throws(()=>post(student,'reply',thread),/unavailable/);
  assert.equal(current().copies.length,2);
  console.log('Passed: private submission, passage binding, role checks, stale writes, reply, revision, resolution, reopening, school and assignment revocation, retained copies.');
} finally {
  run('pg_ctl',['-D',dir,'-m','fast','-w','stop']);
}
