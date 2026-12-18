import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const outfile = resolve('tmp/phase18/profile.mjs');
await build({ stdin: {contents: ['academicProfile','projectWritingFlow','assistedChapterDraft','personalWritingProvider','sourceReview'].map(n=>'export * from "@/lib/'+n+'"').join('\n'),resolveDir:process.cwd()},
  outfile, bundle:true, packages:'external',format:'esm',platform:'node',alias:{'@':resolve('src')},define:{'import.meta.env':'{}'},loader:{'.ttf':'empty'} });
const a = await import(pathToFileURL(outfile));
const form = {title:'Attendance among trainees at Fictional College',progress:{},chapters:{
  _objectiveCount:2, _studyContext:{ objectives:'To describe an old objective.', notes:'NOT_FOR_PROFILE' },
  chapter1:{specificObjectives:'1. To describe attendance.\n2. To assess reported barriers.',researchQuestions:'What is attendance?'},
  chapter3:{studyDesign:'A descriptive cross-sectional survey.'}, chapter4:{}, _tableFigureRegister:[{text:'PRIVATE_ROW'}],
}};
const snapshot=JSON.stringify(form);
const report=a.academicProfile(form,'report','chapter5','discussion');
assert.ok(report.blocked);
assert.ok(report.issues.some(v=>v.includes('Chapter One differs')));
assert.ok(report.issues.some(v=>v.includes('each research question')));
assert.equal(report.objectives.length,2);
assert.doesNotMatch(report.prompt,/NOT_FOR_PROFILE|PRIVATE_ROW|an old objective/);
assert.ok(report.review('If needed, 13 trainees may attend.', '12 trainees attend.').some(v=>v.includes('Numbers')));
assert.ok(report.review('If needed, 13 trainees may attend.', '12 trainees attend.').some(v=>v.includes('qualification')));
console.log('PASS Profile flags objective drift, changed numbers and missing qualifications');
const w=a.projectChapterWorkspace(form,'proposal','chapter1');
let calls=0;
const mock={generate:async prompt=>{calls++;assert.match(prompt,/To assess reported barriers/);return 'Attendance varies among college trainees (Toma, 2025).'},research:async()=>{throw new Error('Unexpected search')}};
await assert.rejects(a.assistedChapterDraft(w,'background','draft',mock,report),/actual findings/);
assert.equal(calls,0);
a.setPersonalDeepSeek('sk-fictional');
let searches=0;
const study=a.academicProfile(form,'proposal','chapter1','background');
await assert.rejects(a.assistedChapterDraft(w,'background','draft',mock,study),/Draft withheld/);
assert.equal(calls,0);
w.sources=[{id:'qa',intendedUse:'background',title:'Trainee attendance',authors:'Toma',year:'2025',citationText:'(Toma, 2025)',apaReference:'Toma, A. (2025). Trainee attendance. Example Press.',notes:'Attendance varied among the college trainees.'}];
const result=await a.assistedChapterDraft(w,'background','draft',{...mock,research:async()=>{searches++;throw new Error('Unexpected search')}},study);
assert.equal(calls,1);
assert.equal(searches,0);
assert.ok(result.notices.some(n=>n.includes('Chapter One differs')));
assert.equal(JSON.stringify(form),snapshot);
assert.throws(()=>a.checkDraftSources('','The study (Toma, 2025) reported attendance.','',[]),/withheld/);
console.log('PASS Missing evidence stops generation; personal provider uses the saved finding; preview preserves the original and rejects unknown citations');
assert.equal(result.workspace.context.objectives,w.context.objectives);
assert.equal(result.workspace.context._confirmedObjectivesFor,w.context._confirmedObjectivesFor);
for(const [section,id] of [['preliminaryPages','titlePage'],['chapter1','introduction'],['references','content'],['appendices','tools']]){
  assert.ok(a.academicProfile({title:'',chapters:{},progress:{}},'proposal',section,id).prompt);
}
