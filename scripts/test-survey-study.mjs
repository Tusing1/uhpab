import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFile} from 'node:fs/promises';
import {DOMParser} from '@xmldom/xmldom';
globalThis.DOMParser=DOMParser;
const outfile=resolve('tmp/survey/run.mjs');
await build({stdin:{contents:['surveyStudy','surveyManuscript','annualStudy','responseAnalysis','studentPlan','academicConsistency','writingRun','runRecovery'].map(n=>'export * from "@/lib/'+n+'"').join('\n'),resolveDir:process.cwd()},outfile,bundle:true,platform:'node',packages:'external',format:'esm',alias:{'@':resolve('src')},define:{'import.meta.env':'{}'},loader:{'.ttf':'empty'}});
const a=await import(pathToFileURL(outfile));
const fixture=process.argv[2];
const ref=i=>'Researcher'+i+'. (2023). Reference for local validation. https://example.org/'+i;
const input=fixture?JSON.parse(await readFile(resolve(fixture,'Study-plan.json'),'utf8')):{
 mode:'published',title:'A questionnaire for regression checks',setting:'the study area',population:'staff',period:'the survey period',
 objectives:['policy awareness','receipt of targets','training history'],items:['Did you hear of the policy?','Were you given targets?','Did you receive training?'].map((prompt,i)=>({objective:i+1,prompt,options:['Yes','No']})),
 size:3,source:ref(23),location:'Survey supplement',sampling:'All eligible responses.',eligibility:'One completed record per respondent.',
 rationale:'Census of available survey records.',costs:[{item:'File',quantity:1,rate:0,reason:'Public file'}],dedication:'',acronyms:['Q: Question'],
 studies:Array.from({length:19},(_,i)=>({reference:ref(i),objective:i%3+1,note:'The study considered a survey of local vaccination staff.'}))
};
const raw=fixture?await readFile(resolve(fixture,'Responses.csv'),'utf8'):'record_id,Q1,Q2,Q3\nR1,Yes,Yes,No\nR2,No,,Yes\nR3,Yes,No,No';
function write(tasks){
 return tasks.map(t=>{
  const vals=Object.fromEntries(Object.entries(t.fields).map(([k,v])=>[k,(t.label==='Proposal methodology'?'We will ':'We did ')+'check '.repeat(parseInt(v)-2)+'records.']));
  const result=a.readAnswers(t,JSON.stringify(vals));
  assert.deepEqual(result.errors,{});
  return result.answers;
 });
}
function draft(data){
 const s=a.surveyPlan(data);
 const chapters=a.surveyProposal(s,write(a.surveyTasks(s)));
 return {title:data.title,type:'proposal',chapters:JSON.parse(JSON.stringify(chapters))};
}
const proposal=draft(input);
const reorder=value=>Array.isArray(value)?value.map(reorder):value&&typeof value==='object'?
 Object.fromEntries(Object.entries(value).reverse().map(([k,v])=>[k,reorder(v)])):value;
assert.equal(a.checkResponses(reorder(proposal),raw).findings.length,3);
const before=JSON.stringify(proposal);
const s=a.savedSurvey(proposal);
const {findings}=a.checkResponses(proposal,raw);
assert.deepEqual(findings.map(f=>f.rows[0].frequency),fixture?[32,21,21]:[2,1,1]);
assert.equal(findings[1].missing,fixture?0:1);
const tasks=a.surveyTasks(s,findings);
assert.ok(!JSON.stringify(tasks).includes('record_id'));
assert.ok(!JSON.stringify(tasks).includes('R1,'));
const report=a.surveyReport(proposal,findings,write(tasks),'bar','');
const terms=proposal.chapters.preliminaryPages.definitions;
assert.match(terms,/Q1.*Q2.*Q3.*denominator/);
assert.equal(report.preliminaryPages.definitions,terms);
for(const c of [proposal.chapters,report])assert.equal(a.savedSurveyDefinitions(c).length,4);
const amended=structuredClone(proposal);
amended.chapters.preliminaryPages.definitions='<p>Student revision.</p>';
assert.equal(a.surveyReport(amended,findings,write(tasks),'bar','').preliminaryPages.definitions,'<p>Student revision.</p>');
delete amended.chapters.preliminaryPages.definitions;
assert.equal(a.surveyReport(amended,findings,write(tasks),'bar','').preliminaryPages.definitions,terms);
const multiple=structuredClone(input);
multiple.items[0].options=['Often','Sometimes','Never'];
assert.match(a.surveyDefinitions(a.surveyPlan(multiple))[0].meaning,/Often; Sometimes; Never/);
assert.equal(a.currentAnalysis(report).length,3);
assert.equal(a.currentAnalysis(reorder(JSON.parse(JSON.stringify(report)))).length,3);
assert.equal(a.currentAnalysis({...report,_dataQuestions:report._dataQuestions.slice(1)}).length,0);
assert.equal(report.responseDataOrigin,undefined);
assert.equal(report._tableFigureRegister.length,6);
assert.ok(!JSON.stringify(report).includes('record_id'));
assert.equal(JSON.stringify(proposal),before);
assert.match(report.chapter4.introduction,/secondary analysis/);
for(const [type,chapters] of [['proposal',proposal.chapters],['report',report]]){
 const plan=a.studentPlan({title:input.title,chapters},type);
 console.log(type,a.academicConsistency(plan,chapters,type).findings.map(x=>x.rule));
}
for(const bad of [raw.replace('Q1','phone'),raw.replace('R2,','R1,'),raw.replace('Yes','invalid'),raw.trim().split('\n').slice(0,-1).join('\n'),raw.replace('record_id','id')])assert.throws(()=>a.checkResponses(proposal,bad));
const stale=structuredClone(proposal);
stale.chapters.appendices.tools+='edited';
assert.deepEqual(a.savedSurveyDefinitions(stale.chapters),[]);
assert.throws(()=>a.checkResponses(stale,raw));
const changed=structuredClone(proposal);
changed.chapters._surveyPlan.items[0].options.reverse();
assert.throws(()=>a.checkResponses(changed,raw));
const simulated=structuredClone(proposal);
simulated.chapters.responseDataOrigin='simulated';
assert.throws(()=>a.checkResponses(simulated,raw));
const field=draft({...input,source:'',location:'',mode:'field',studies:[...input.studies,{objective:1,reference:ref(99),note:'A study considered local training experiences among district teams.'}]});
const collected=a.checkResponses(field,raw).findings;
assert.throws(()=>a.surveyReport(field,collected,write(tasks),'pie',''));
const fieldReport=a.surveyReport(field,collected,write(tasks),'pie','Field procedures supplied for testing only.');
assert.equal(fieldReport.responseDataOrigin,'collected');
assert.equal(a.currentAnalysis(fieldReport).length,3);
// Stop after a successful stage, reload from the tab, then retry only the save.
async function interrupted(plan,route,results){
 const tasks=a.surveyTasks(plan,results);
 const binding=await a.runBinding(plan.data,tasks);
 const store=new Map();
 const tab={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
 let run=a.newRun('student',binding),stop=true,calls=0;
 const runDraft=()=>a.writeStages({tasks,run,check:()=>{
   if(stop&&run.parts.length===1)throw Error('Stopped');
 },status:()=>{},pause:async()=>{},cooldown:()=>false,
 checkpoint:()=>a.saveRun(tab,route,run,plan.data),
 send:async prompt=>{
   const status={remaining:20-calls,code:'ok'};
   if(!prompt)return status;
   const task=tasks[calls++];
   assert.equal(prompt,a.taskPrompt(task));
   return {...status,provider:calls===1?'DeepSeek':'Gemini',text:JSON.stringify(write([task])[0])};
 }});
 await assert.rejects(runDraft(),/Stopped/);
 const restored=a.loadRun(tab,'student',route);
 if(results)assert.equal(restored.plan,undefined);
 else assert.deepEqual(a.surveyPlan(restored.plan).data,plan.data);
 run=restored.run;
 a.validateRun(run,'student',binding,tasks);
 stop=false;
 await runDraft();
 await runDraft();
 assert.equal(calls,tasks.length);
 return run;
}
const proposalRun=await interrupted(s,'survey');
const resumed={...proposal,chapters:a.surveyProposal(s,proposalRun.parts,proposalRun.providers)};
const checked=a.checkResponses(resumed,raw);
const reportRun=await interrupted(a.savedSurvey(resumed),'report:linked',checked.findings);
const linked=a.surveyReport(resumed,checked.findings,reportRun.parts,'bar','',reportRun.providers);
assert.match(linked.preliminaryPages.acknowledgement,/DeepSeek and Gemini/);
assert.deepEqual(a.currentAnalysis(linked),a.currentAnalysis(report));
assert.deepEqual(linked.chapter5,report.chapter5);
assert.deepEqual(linked.preliminaryPages.definitions,report.preliminaryPages.definitions);
console.log('PASS interrupted proposal and report, validated response totals and provider disclosure');
console.log('PASS survey proposal, source attribution, invalid rows, privacy, chapter linkage, collected route, charts and report');
