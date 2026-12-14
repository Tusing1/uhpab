import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {unzipSync,strFromU8} from 'fflate';
mkdirSync('tmp/phase17',{recursive:true});
const outfile=resolve('tmp/phase17/check.mjs');
await build({stdin:{contents:['submissionReview','studentPlan','api','sectionRecovery','projectSectionNavigation','reportDraft','projectPersistence'].map(n=>'export * from "@/lib/'+n+'"').join('\n'),resolveDir:process.cwd()},outfile,bundle:true,packages:'external',format:'esm',platform:'node',alias:{'@':resolve('src')},define:{'import.meta.env':'{}'},loader:{'.ttf':'empty'}});
const a=await import(pathToFileURL(outfile));
const test=async(name,fn)=>{await fn();console.log('PASS '+name)};
const phrase='Students described a long journey to school on the days when classes started early.';
const proposal={id:'sample',type:'proposal',title:'Transport and school attendance among students in Example District',userId:'learner',schoolId:'school',chapters:{
 chapter1:{specificObjectives:'To determine transport barriers.',background:phrase+' (Kato, 2020).'},
 chapter2:{body:phrase+' (Kato, 2020). “Example quotation in a teaching draft without a locator.”'},
 chapter3:{sampleSize:'A sample of 150 students.'},_studyContext:{notes:'PrivateTestNote'},references:{content:''}}};

const values=new Map();
const store={get length(){return values.size},key:i=>[...values.keys()][i],setItem:(k,v)=>values.set(k,v),getItem:k=>values.get(k)??null,removeItem:k=>values.delete(k)};
const key=a.recoveryKey('learner','sample','chapter2','introduction');
await test('Tab draft resumes the right component for its owner only',()=>{
 a.writeCopy(store,key,'v1',phrase);
 assert.equal(a.getCopy(store,key).html,phrase);
 assert.equal(a.availableCopies(store,'other').length,0);
 const [entry]=a.availableCopies(store,'learner');
 assert.equal(a.savedWritingSection('proposal',entry),'2.0 Introduction');
 assert.deepEqual(a.projectWritingTarget('proposal','',entry),{section:'chapter2',component:'introduction'});
});
await test('A different revision cannot replace a pending draft',()=>{
 assert.throws(()=>a.writeCopy(store,key,'v2','New'));
 assert.equal(a.getCopy(store,key).html,phrase);
 assert.throws(()=>a.writeCopy(store,key,'v1','x'.repeat(300001)));
});
await test('Expired or malformed copies are removed and sign out preserves unrelated keys',()=>{
 assert.equal(a.getCopy(store,key,Date.now()+43200000),null);
 store.setItem(key,'{');assert.equal(a.getCopy(store,key),null);
 store.setItem('settings','keep');a.writeCopy(store,key,'v1','');a.clearSessionCopies(store);
 assert.deepEqual([...values.keys()],['settings']);
});
await test('Saved proposal to report, Chapter 4 review and Word export preserve the original',async()=>{
 proposal.updatedAt=proposal.createdAt='2026-12-10T00:00:00.000Z';
 proposal.progress=a.defaultProjectProgress('proposal');
 const saved=structuredClone(proposal);
 assert.throws(()=>a.draftFromSavedProposal(proposal,{...saved,updatedAt:'changed'},'learner'));
 const report=a.draftFromSavedProposal(proposal,saved,'learner');
 assert.equal(report.chapters._reportOrigin.proposalId,saved.id);
 assert.deepEqual(report.chapters.chapter4,{});
 assert.equal(report.chapters.chapter1.background,saved.chapters.chapter1.background);
 report.chapters.chapter4.introduction='<p>Transport findings from simulated interviews.</p>';
 const step=a.projectWritingTarget('report','?section=chapter4&component=introduction');
 assert.equal(step.section,'chapter4');
 assert.equal(a.practiceGuide('report',a.studentPlan(report,'report'),{}).total,100);
 const file=await a.buildTemplateDocx('report',report);
 const xml=strFromU8(unzipSync(new Uint8Array(await file.arrayBuffer()))['word/document.xml']);
 assert.match(xml,/Transport findings from simulated interviews/);
 assert.doesNotMatch(xml,/PrivateTestNote/);
 assert.deepEqual(proposal,saved);
});
