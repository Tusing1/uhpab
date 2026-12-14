import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {unzipSync,strFromU8} from 'fflate';
mkdirSync('tmp/phase16',{recursive:true});
const outfile=resolve('tmp/phase16/check.mjs');
await build({stdin:{contents:['submissionReview','studentPlan','api'].map(n=>'export * from "@/lib/'+n+'"').join('\n'),resolveDir:process.cwd()},outfile,bundle:true,packages:'external',format:'esm',platform:'node',alias:{'@':resolve('src')},define:{'import.meta.env':'{}'},loader:{'.ttf':'empty'}});
const a=await import(pathToFileURL(outfile));
const test=async(name,fn)=>{await fn();console.log('PASS '+name)};
const phrase='Students described a long journey to school on the days when classes started early.';
const proposal={id:'sample',type:'proposal',title:'Transport and school attendance among students in Example District',userId:'learner',schoolId:'school',chapters:{
 chapter1:{specificObjectives:'To determine transport barriers.',background:phrase+' (Kato, 2020).'},
 chapter2:{body:phrase+' (Kato, 2020). “Example quotation in a teaching draft without a locator.”'},
 chapter3:{sampleSize:'A sample of 150 students.'},_studyContext:{notes:'PrivateTestNote'},references:{content:''}}};
const report=structuredClone(proposal);report.type='report';report.id='report';report.chapters._reportOrigin={proposalId:'sample'};
report.chapters.chapter3.sampleSize='A sample of 134 students.';
const snapshot=JSON.stringify(report);
const plan=a.studentPlan(report,'report');
for(const [p,total] of [[proposal,64],[report,100]]){
 await test(p.type+' practice guide maps every criterion and balances its weights',()=>{
   const view=a.studentPlan(p,p.type);
   const guide=a.practiceGuide(p.type,view,{});
   assert.equal(guide.total,total);assert.equal(guide.assessed,0);
   const all=guide.groups.flatMap(g=>g.criteria);
   for(const c of all)assert.ok(c.target,c.id);
   assert.equal(new Set(all.map(c=>c.id)).size,all.length);
   assert.equal(all.some(c=>c.id==='similarity-report'),p.type==='report');
   const scored=a.practiceGuide(p.type,view,Object.fromEntries(all.map(c=>[c.id,1])));
   assert.equal(scored.earned,total);assert.equal(scored.remaining,0);
 });
}
await test('Zero, half and pending are distinct and scoped to the rubric',()=>{
 const g=a.practiceGuide('report',plan,{'title-page':0,background:0.5,unknown:1});
 assert.equal(g.earned,1.5);assert.equal(g.assessed,4);
 assert.equal(g.groups[0].criteria[0].earned,0);assert.equal(g.groups[0].criteria[1].earned,undefined);
});
await test('Linked proposal must belong to the same learner and school',()=>{
 assert.equal(a.linkedProposal(report,[proposal]),proposal);
 for(const other of [{userId:'someone'},{schoolId:'elsewhere'},{id:'other'},{type:'report'}])
   assert.equal(a.linkedProposal(report,[{...proposal,...other}]),undefined);
});
const issues=a.submissionIssues(plan,report.title,proposal);
await test('Only changed study fields are compared',()=>{
 const diff=issues.filter(i=>i.area==='Proposal');
 assert.equal(diff.length,1);assert.equal(diff[0].target.component,'sampleSize');
 assert.match(diff[0].before,/150/);assert.match(diff[0].after,/134/);
 assert.ok(!a.submissionIssues(plan,report.title).some(i=>i.area==='Proposal'));
});
await test('Every citation location links to the source section and bibliography',()=>{
 const missing=issues.filter(i=>i.area==='Sources');
 assert.deepEqual(missing.map(i=>i.target.section),['chapter1','chapter2']);
 assert.ok(missing.every(i=>i.other===plan.refs));
 const copy=structuredClone(report);
 copy.chapters.references.content='Kato, J. (2020). School transport and equity in rural districts. Example Press.';
 assert.ok(!a.submissionIssues(a.studentPlan(copy,'report'),copy.title).some(i=>i.area==='Sources'));
});
await test('Checks repetition and quoted wording in manuscript sections only',()=>{
 const flags=issues.filter(i=>i.area==='Wording');
 assert.ok(flags.some(i=>i.other?.component==='background'&&i.target.component==='body'));
 assert.ok(flags.some(i=>i.title.includes('quotation')));
 assert.ok(!JSON.stringify(flags).includes('PrivateTestNote'));
});
await test('Review record omits draft excerpts and shows pending criteria and manual confirmations',()=>{
 const text=a.reviewRecord(a.practiceGuide('report',plan,{background:0.5}),issues,[0,2]);
 assert.match(text,/1.5\/3/);assert.match(text,/Pending/);assert.equal(text.match(/\[x\]/g).length,2);
 assert.doesNotMatch(text,/PrivateTestNote|134 students|Example quotation/);
 assert.equal(JSON.stringify(report),snapshot);
});
await test('Word contents field has active links and automatic field updates',async()=>{
 const file=await a.buildTemplateDocx('proposal',proposal);
 const entries=unzipSync(new Uint8Array(await file.arrayBuffer()));
 assert.match(strFromU8(entries['word/document.xml']),/TOC[^<]*\\h/);
 assert.match(strFromU8(entries['word/settings.xml']),/updateFields/);
});
