import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const outfile=resolve('tmp/phase24/check.mjs');
const modules=['submissionWorkspace','studentPlan','researchQuality','researchCompanion','submissionReview'];
await build({stdin:{contents:modules.map(n=>'export * from "@/lib/'+n+'"').join('\n'),resolveDir:process.cwd()},
  outfile,bundle:true,platform:'node',format:'esm',packages:'external',alias:{'@':resolve('src')},define:{'import.meta.env':'{}'}});
const a=await import(pathToFileURL(outfile));
const data=new Map();
globalThis.sessionStorage={getItem:k=>data.get(k)};
for(const type of ['proposal','report']){
  const project={type,userId:'fictional',id:'p1',updatedAt:'2026-12-14',title:'Attendance among trainees at Luma College',chapters:{
    chapter1:{specificObjectives:'To determine attendance at Luma College.',background:'Ali (2024) described attendance.'},
    chapter4:{objectiveFindings:'Attendance was 15 of 24 (18.75%).'},
    _tableFigureRegister:[{type:'Table',number:'Table 4.1',total:24,rows:[{label:'Yes',frequency:15,percentage:'bad'},{label:'No',frequency:9,percentage:37.5}]}]
  }};
  const before=structuredClone(project);
  const plan=a.studentPlan(project,type);
  const ratings={background:0.5,'title-page':0};
  const guide=a.practiceGuide(type,plan,ratings);
  const queue=a.submissionTasks(plan,a.researchQuality(project,plan).advice,a.companion(project.chapters,plan,type==='report').actions,a.submissionIssues(plan,project.title),guide);
  assert.ok(queue.every((t,i)=>plan.steps.includes(t.target)&&(!i||queue[i-1].fix||!t.fix)));
  assert.equal(queue.filter(t=>t.title==='Trace Ali (2024)').length,1);
  assert.equal(queue.filter(t=>t.area==='Assessment').length,2);
  assert.ok(queue.some(t=>t.target.section==='appendices'));
  assert.equal(queue.some(t=>t.title==='Table 4.1 presentation'),type==='report');
  assert.equal(queue.some(t=>t.detail.includes('62.5%')),type==='report');
  const key=a.revisionKey(project);
  data.set(key,JSON.stringify({ratings:{...ratings,abstract:7},checks:[0,0,-1,99],body:'PRIVATE'}));
  assert.deepEqual(a.restoreReview(key,guide),{ratings,checks:[0]});
  for(const change of [{id:'other'},{userId:'other'},{updatedAt:'later'}])
    assert.deepEqual(a.restoreReview(a.revisionKey({...project,...change}),guide),{ratings:{},checks:[]});
  data.set(key,'{');
  assert.deepEqual(a.restoreReview(key,guide),{ratings:{},checks:[]});
  assert.deepEqual(project,before);
  console.log('PASS',type,'priorities, links, percentages, rubric, private revision recovery');
}
