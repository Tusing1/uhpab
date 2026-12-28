import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const outfile=resolve('tmp/phase42/recovery.mjs');
await build({stdin:{contents:'export * from "./src/lib/runRecovery";export * from "./src/lib/sectionRecovery";export * from "./src/lib/writingRun";',
  resolveDir:process.cwd()},platform:'node',format:'esm',bundle:true,packages:'external',outfile,
  alias:{'@':resolve('src')},define:{'import.meta.env':'{}'},loader:{'.ttf':'empty'}});
const {runKey,saveRun,loadRun,clearRunCopies,writeStages,runBinding,newRun,validateRun}=await import(pathToFileURL(outfile));
const map=new Map();
const store={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k),
  get length(){return map.size},key:i=>Array.from(map.keys())[i]};
const tasks=['Background','Discussion'].map(label=>({label,fields:{text:'10 words'},context:'School survey'}));
const plan={title:'School survey'};
const binding=await runBinding(plan,tasks,'revision');
const ok={code:'ok',remaining:8,provider:'DeepSeek',text:JSON.stringify({text:'The survey describes reported experiences within the participating school.'})};
const args=run=>({tasks,run,status:()=>{},check:()=>{},checkpoint:()=>saveRun(store,'report:a',run,{record_id:'do not store'}),
  pause:async()=>{},cooldown:e=>e.message==='cooldown'});
let run=newRun('student',binding);
let requests=[];
const send=async prompt=>{
  if(!prompt)return ok;
  requests.push(prompt);
  if(requests.length===2)throw Error('disconnected');
  return ok;
};
await assert.rejects(writeStages({...args(run),send}),/disconnected/);
assert.equal(requests.length,2);
assert.equal(run.parts.length,1);
assert(!store.getItem(runKey('student','report:a')).includes('record_id'));
assert.equal(loadRun(store,'student','report:b'),undefined);
assert.equal(loadRun(store,'other','report:a'),undefined);
run=loadRun(store,'student','report:a').run;
assert.equal(run.pending,true);
for(const bad of [await runBinding(plan,tasks,'new revision'),await runBinding({...plan,title:'different'},tasks,'revision'),
 await runBinding(plan,[{...tasks[0],context:'different results'},tasks[1]],'revision')]){
 assert.throws(()=>validateRun(run,'student',bad,tasks));
}
assert.throws(()=>validateRun(run,'other',binding,tasks));
const tampered=structuredClone(run);
tampered.parts[0].text='<unsafe>';
assert.throws(()=>validateRun(tampered,'student',binding,tasks));
validateRun(run,'student',binding,tasks);
await writeStages({...args(run),send:async prompt=>({...await send(prompt),provider:'Gemini'})});
assert.equal(run.parts.length,2);
assert.equal(requests.length,3);
assert.deepEqual(run.providers,['DeepSeek','Gemini']);
assert.match(requests[2],/Discussion/);
assert.equal(run.pending,false);
const recovered=loadRun(store,'student','report:a').run;
assert.equal(run.id,recovered.id);
await writeStages({...args(recovered),send:async()=>assert.fail('Save-only retries cannot request writing')});
console.log('PASS interruption, privacy, account, validation, source binding, fallback and save-only retries');
const time=Date.now();
saveRun(store,'survey',run,plan,time);
assert.deepEqual(loadRun(store,'student','survey',time).plan,plan);
assert(!loadRun(store,'student','survey',time+43200000));
store.setItem('other-key','kept');
clearRunCopies(store);
assert.deepEqual([...map.keys()],['other-key']);
const base=()=>({...args(newRun('student',binding)),checkpoint:()=>{}});
for(const usage of [{remaining:1,code:'ok'},{remaining:4,code:'shared_limit'}]){
 await assert.rejects(writeStages({...base(),send:async p=>{assert(!p);return usage}}),/requests needed|shared writing/);
}
let calls=0;
const throttle=base();
await writeStages({...throttle,send:async p=>{if(p&&++calls===1)throw Error('cooldown');return ok}});
assert.equal(throttle.run.requests,2);
assert.equal(calls,3);
let stopped=false;
const halt=base();
await assert.rejects(writeStages({...halt,check:()=>{if(stopped)throw Error('stopped')},send:async p=>{if(p)stopped=true;return ok}}),/stopped/);
assert.equal(halt.run.parts.length,1);
const limit=base();
limit.run.requests=2;
await assert.rejects(writeStages({...limit,send:async p=>p?{...ok,text:'{}'}:ok}),/request limit/);
assert.equal(limit.run.requests,3);
console.log('PASS expiry, sign-out, budgets, cooldown, stop and repair ceiling');
