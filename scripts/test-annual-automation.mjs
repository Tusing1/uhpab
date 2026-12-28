import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFile} from 'node:fs/promises';
const outfile=resolve('tmp/annual-study/run.mjs');
await build({stdin:{contents:['annualStudy','annualManuscript','manuscriptCitationLinks','manuscriptContent','manuscriptCorrection','researchFormulation','manuscriptTableLayout'].map(n=>'export * from "@/lib/'+n+'"').join('\n'),resolveDir:process.cwd()},outfile,bundle:true,platform:'node',packages:'external',format:'esm',alias:{'@':resolve('src')},define:{'import.meta.env':'{}'},loader:{'.ttf':'empty'}});
const a=await import(pathToFileURL(outfile));
const example={title:'Annual first and third dose comparison in Uganda',population:'surviving infants',setting:'Uganda',first:'first-dose coverage',second:'third-dose coverage',
 series:'Year,DTP1,DTP3\n2022,94,89\n2023,95,91',source:'WHO & UNICEF. (2024). National estimates. https://example.org/dataset',location:'Estimate rows in the national profile',
 studies:Array.from({length:20},(_,i)=>({objective:i%3+1,reference:'Study'+i+'. (2021). Test reference only. https://example.org/2024-093619/'+i,note:'Evidence note for testing a published annual comparison only.'}))};
const input=process.argv[2]?JSON.parse(await readFile(process.argv[2],'utf8')):example;
const s=a.readAnnualStudy(input),tasks=a.writingTasks(s);
assert.equal(tasks.length,7);
assert.throws(()=>a.readAnnualStudy({...input,series:'Year,A,B\n2020,14,19\n2022,17,20'}));
assert.throws(()=>a.readAnnualStudy({...input,series:'Year,A,B\n2020,14,19\n2021,117,20'}));
assert.throws(()=>a.readAnnualStudy({...input,studies:input.studies.map((v,i)=>i?v:input.studies[1])}));
assert.throws(()=>a.readAnnualStudy({...input,title:'address@example.org'}));
assert.ok(tasks.every(t=>!a.taskPrompt(t).includes('https://')));
const responses=tasks.map(t=>{
 const valid=Object.fromEntries(Object.entries(t.fields).map(([k,v])=>[k,(t.label.startsWith('Proposal')?'We will ':'We did ')+'check '.repeat(parseInt(v.match(/\d+/)[0])-2)+'records.']));
 const good=a.readAnswers(t,JSON.stringify(valid));
 assert.deepEqual(good.errors,{});
 const key=Object.keys(valid)[0];
 for(const bad of [' 99%',' <script>', ' was approved',' (Jones, 2020)']){
   const broken=a.readAnswers(t,JSON.stringify({...valid,[key]:valid[key]+bad}));
   assert.deepEqual(Object.keys(broken.errors),[key]);
   assert.deepEqual(a.readAnswers(t,JSON.stringify({[key]:valid[key]}),broken.answers),good);
 }
 return good.answers;
});
const {proposal,report}=a.annualManuscripts(s,responses,['DeepSeek']);
assert.equal(proposal._annualSeries,undefined);
assert.equal(report._annualSeries,input.series);
assert.ok(!report._sectionReviews&&!report.appendices.similarityReport);
assert.match(report.chapter4.objectiveFindings,/4 percentage points in 2023/);
assert.doesNotMatch(report.chapter3.studyDesign,/will/);
assert.match(proposal.chapter3.studyDesign,/will/);
assert.equal(a.readResearchList(report.chapter1.specificObjectives).length,3);
assert.equal(a.readResearchQuestions(report.chapter1.researchQuestions).length,3);
const links=a.manuscriptReferenceLinks(report.references.content);
assert.equal(links.length,21);
assert.equal(a.manuscriptReferenceLinks('<p>Rita, M. (2024). Children aged 12\u2009months. https://example.org/study</p>')[0].text,
 'Rita, M. (2024). Children aged 12 months. https://example.org/study');
assert.match(proposal.appendices.budget,/Quantity.+Unit rate.+Cost.+Justification/);
assert.match(tasks.at(-1).fields.teaching,/During the next teaching session/);
for(const source of s.sources)assert.equal(a.manuscriptCitationSpans(source.citationText,links).length,1,source.citationText);
assert.deepEqual(a.ganttPeriods([['Activity','Stage 1'],['Analysis','X']]),[['Stage','1']]);
const long='Sentence about a record. '.repeat(10);
assert.ok(a.cleanManuscriptSection('<h3>'+long+'</h3>','Approval','appendices','ethicalRequirements').html.startsWith('<p>'));
console.log('PASS seven stages, source matching, selective repair, permissions, signed gaps, appendix headings and objectives');
