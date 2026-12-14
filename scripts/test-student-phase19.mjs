// Local print integration: requires @napi-rs/canvas and installed Times New Roman.
import {build} from 'esbuild';
import {DOMParser} from '@xmldom/xmldom';
import {createCanvas} from '@napi-rs/canvas';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const out=resolve('tmp/phase19');
await build({stdin:{contents:['api','manuscriptPdfModel','manuscriptPdfRuntime','researchInstrument','studyFramework','reportDraft'].map(n=>'export * from "@/lib/'+n+'"').join('\n')+
  '\nexport {proposalStructure,reportStructure} from "@/data/uhpabGuidelines";', resolveDir:process.cwd()},outfile:out+'/print.mjs',platform:'node',format:'esm',bundle:true,packages:'external',alias:{'@':resolve('src')},define:{'import.meta.env':'{}'},loader:{'.ttf':'empty'}});
const a=await import(pathToFileURL(out+'/print.mjs'));
globalThis.DOMParser=DOMParser;
globalThis.document={createElement(name){assert.equal(name,'canvas');return createCanvas(1,1)}};
const fonts=Object.fromEntries(Object.entries({normal:'times',bold:'timesbd',italics:'timesi',bolditalics:'timesbi'}).map(([k,v])=>[k,new Uint8Array(readFileSync(resolve(process.env.TIMES_DIR||'C:/Windows/Fonts',v+'.ttf')))]));
const objectives=['To describe session attendance among trainees.','To identify reported scheduling barriers.'];
const tool={version:1,kind:'questionnaire',instructions:'Do not enter your name. Answer for the last four weeks only.',questions:[
  {id:'a',objective:1,text:'How many practical sessions did you attend?',response:'number',options:[]},
  {id:'b',objective:1,text:'Did you attend the most recent session?',response:'single',options:['Yes','No','Unsure']},
  {id:'c',objective:2,text:'What prevented you from attending a session?',response:'multiple',options:['Placement duties','Transport delays','No barriers']},
  {id:'d',objective:2,text:'What change to the timetable would you suggest?',response:'text',options:[]}]};
const framework={enabled:true,factors:'Placement schedules\nTravel time\nNotice of timetable changes',context:'Supervised practice at fictional Luma College',outcome:'Practical session attendance',explanation:'The framework links scheduling and travel conditions to attendance. It does not establish a causal relationship.'};
assert.ok(a.frameworkIssue({...framework,outcome:''}));
assert.ok(a.frameworkIssue({...framework,factors:'Repeat\nRepeat'}));
assert.equal(a.frameworkIssue(framework),'');
const months=Array.from({length:12},(_,i)=>'Month '+(i+1));
const workPlan='<table><tr><th>Activity</th>'+months.map(m=>'<th>'+m+'</th>').join('')+'</tr>'+['Protocol review','Questionnaire pilot','Fieldwork','Analysis','Report review'].map((label,i)=>'<tr><td>'+label+'</td>'+months.map((_,j)=>'<td>'+(j>=i*2&&j<i*2+3?'X':'')+'</td>').join('')+'</tr>').join('')+'</table>';
const sample={title:'Practical attendance and reported scheduling barriers among trainees at fictional Luma College',student:{name:'Synthetic candidate',htin:'TEST-019',className:'Diploma in Nursing'}};
const rows=[{label:'Attended',frequency:18},{label:'Absent',frequency:12}];
const items=['table','pie','bar'].map((kind,i)=>({id:'test'+i,objectiveKey:'objective1',type:i?'Figure':'Table',number:i?'Figure 4.'+i:'Table 4.1',title:['Attendance by category','Attendance at the last practical session','Attendance counts by status'][i],chartType:kind,rows}));
for(const type of ['proposal','report']){
 const proposal=type==='proposal';
 const chapters={_conceptualFramework:framework,_objectiveCount:2,_tableFigureRegister:proposal?[]:items,
  chapter1:{introduction:'This study examines practical attendance and scheduling at Luma College.',background:'The fictional college offers weekly supervised practice. Rotating placement schedules may overlap with the timetable.',specificObjectives:objectives.join('\n'),researchQuestions:'What is the session attendance among trainees?\nWhat are the reported scheduling barriers?'},
  chapter2:{body:'The literature review distinguishes attendance records from self-reported barriers.'},
  chapter3:{studyDesign:'A descriptive cross-sectional survey '+(proposal?'will document':'documented')+' attendance patterns without inferring causation.'},
  appendices:{tools:a.instrumentHtml(tool,objectives),...(proposal?{workPlan,budget:'Printing: 30 copies at UGX 500 each. Total: UGX 15,000.'}:{})},
  references:{content:'Luma, P. (2025). Practical attendance records. Fictional College Press.'}};
 if(!proposal) Object.assign(chapters,{chapter4:{objectiveFindings:'Eighteen of 30 trainees (60%) attended the last session. Twelve (40%) did not attend.'},chapter5:{discussion:'Scheduling conflicts were reported but these findings do not establish causation.'}});
 const project={...sample,chapters,type};
 if(proposal) assert.deepEqual(a.sharedReportChapters(project)._conceptualFramework,framework);
 const doc=await a.buildTemplateDocx(type,project);
 writeFileSync(out+'/'+type+'.docx',new Uint8Array(await doc.arrayBuffer()));
 const model=await a.manuscriptPdfModel(doc,sample.title);
 const paragraphs=model.blocks.filter(b=>b.kind==='paragraph');
 const question=paragraphs.find(b=>b.runs.some(r=>r.text.includes('What change to the timetable')));
 assert.ok(question?.keepLines && question?.indentPoints===22,'keep question and answer lines together');
 assert.equal(paragraphs.filter(b=>b.caption && b.runs.some(r=>r.text.includes('Conceptual framework'))).length,1);
 const tables=model.blocks.filter(b=>b.kind==='table');
 assert.equal(model.blocks.filter(b=>b.kind==='image').length,proposal?1:3);
 if(proposal) assert.ok(tables.some(t=>t.cellFills.flat().some(Boolean)),'missing active work plan cells');
 if (proposal) assert.equal(tables.flatMap(t=>t.cellFills.flat()).filter(fill=>fill==='#222222').length,15);
 const result=await a.renderManuscriptPdf(model,fonts);
 writeFileSync(out+'/'+type+'.pdf',new Uint8Array(await result.blob.arrayBuffer()));
 console.log('PASS '+type, result.pages,'pages;',tables.length,'tables;',model.blocks.filter(b=>b.kind==='image').length,'figures');
}
