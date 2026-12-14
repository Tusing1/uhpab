import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {DOMParser} from '@xmldom/xmldom';
import {zipSync,strToU8} from 'fflate';
globalThis.DOMParser=DOMParser;
mkdirSync('tmp/phase15',{recursive:true});
const outfile=resolve('tmp/phase15/check.mjs');
await build({stdin:{contents:['studyData','surveyWorkbook','reportDraft','reportTrace','researchQuality','studentPlan'].map(n=>'export * from "@/lib/'+n+'"').join('\n'),resolveDir:process.cwd()},outfile,bundle:true,packages:'external',format:'esm',platform:'node',alias:{'@':resolve('src')},define:{'import.meta.env':'{}'},loader:{'.ttf':'empty'}});
const a=await import(pathToFileURL(outfile));
function test(name,fn){fn();console.log('PASS '+name)}
const obj='To determine transport barriers among learners.';
const q={objective:obj,prompt:'Did you travel by bus?',options:['Yes','No'],code:'Q1'};
test('Objective alignment, unique codes and distinct labels',()=>{
 assert.equal(a.validateQuestion(q,[],[obj]),'');
 assert.ok(a.validateQuestion(q,[q],[obj]));
 assert.ok(a.validateQuestion(q,[],['Old aim']));
 assert.ok(a.validateQuestion({...q,options:['No','no']},[],[obj]));
 assert.equal(a.questionIndex(q,['Another aim',obj]),1);
});
test('Report copies the codebook without sharing references or raw data',()=>{
 const source={chapters:{_dataQuestions:[q],_rawResponses:['secret']}};
 const copy=a.sharedReportChapters(source);
 assert.deepEqual(copy._dataQuestions,[q]);assert.notEqual(copy._dataQuestions[0],q);
 assert.equal(copy._rawResponses,undefined);
});
test('CSV, tab, semicolon, BOM, embedded comma, quotes and line breaks',()=>{
 assert.deepEqual(a.parseSurvey('\uFEFFQ1,Q2\r\n"bus, car","a""b\nc"\r\n').rows,[['bus, car','a"b\nc']]);
 for(const sep of ['\t',';'])assert.equal(a.parseSurvey('a'+sep+'b\n1'+sep+'2').rows[0][1],'2');
 assert.match(a.csv([['=1+1']]),/^"'/);
});
test('Ambiguous, identifying and broken input is refused',()=>{
 for(const s of ['name,x\nA,1','date of birth,Q\nx,1','Q,q\n1,2','a,b\n1','q\n"x','q\n=SUM(A1)','record_id,q\na,1\nA,2','record_id,q\n,1','q'])assert.throws(()=>a.parseSurvey(s),s);
});
const data=a.parseSurvey('record_id,Q1\nA, 1 \nB,No\nC,YES\nD,\nE,NA');
const s=a.summarise(data,1,false,'NA',q.options);
test('Missing values excluded and codes decoded without changing source data',()=>{
 assert.equal(s.valid,3);assert.equal(s.missing,2);assert.equal(s.rows[0].percentage,66.7);
 assert.equal(data.trimmed,1);assert.equal(data.rows[0][1],'1');assert.ok(!a.interpretation(s).includes('record_id'));
});
test('Unknown codes block interpretation and ties are explicit',()=>{
 const r=a.summarise(data,1,false,'',q.options);assert.deepEqual(r.invalid,[6]);assert.equal(a.interpretation(r),'');
 assert.match(a.interpretation(a.summarise(a.parseSurvey('x\nred\nblue'),0,false,'')),/Joint/);
});
test('Quantities use sample SD, sorted median and valid denominators',()=>{
 const r=a.summarise(a.parseSurvey('x\n4\n1\n3\n2\nNA'),0,true,'NA');
 assert.deepEqual(r.stats,{mean:2.5,median:2.5,min:1,max:4,sd:Math.sqrt(5/3)});
 assert.equal(a.summarise(a.parseSurvey('x\n0'),0,true,'').stats.sd,null);
 assert.equal(a.summarise(a.parseSurvey('x\nzero'),0,true,'').invalid.length,1);
 assert.equal(a.summarise(a.parseSurvey('x\nNA'),0,true,'NA').stats,null);
});
const make=(value,extra={})=>zipSync({
 'xl/workbook.xml':strToU8('<workbook><sheets><sheet name="Test"/></sheets></workbook>'),
 'xl/sharedStrings.xml':strToU8('<sst><si><t>Q1</t></si></sst>'),
 'xl/worksheets/sheet1.xml':strToU8('<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="inlineStr"><is><t>Q2</t></is></c></row><row r="2">'+value+'</row></sheetData></worksheet>'),...extra});
test('Excel preserves sparse columns, shared strings and inline strings',()=>{
 const d=a.workbook(make('<c r="B2"><v>25</v></c>'));
 assert.deepEqual(d.headers,['Q1','Q2']);assert.deepEqual(d.rows,[['','25']]);
});
test('Excel formulas, extra sheets and formatted dates are refused',()=>{
 assert.throws(()=>a.workbook(make('<c r="A2"><f>A3</f><v>0</v></c>')),/formula/);
 assert.throws(()=>a.workbook(make('',{'xl/worksheets/sheet2.xml':strToU8('<x/>')})),/single-sheet/);
 assert.throws(()=>a.workbook(make('<c r="A2" s="0"><v>43444</v></c>',{'xl/styles.xml':strToU8('<styleSheet><cellXfs><xf numFmtId="14"/></cellXfs></styleSheet>')})),/dates/);
});
test('Registered findings cannot follow a different objective after reordering',()=>{
 const chapters={chapter1:{specificObjectives:obj},_tableFigureRegister:[{number:'Table 4.1',objectiveKey:'objective1',linkedObjective:obj,rows:s.rows,total:3}]};
 assert.equal(a.traceReport(chapters)[0].results.length,1);
 chapters.chapter1.specificObjectives='To identify social barriers among learners.';
 assert.equal(a.traceReport(chapters)[0].results.length,0);
 const draft={title:'Barriers among learners',type:'report',chapters};
 assert.ok(a.researchQuality(draft,a.studentPlan(draft,'report')).advice.some(x=>x.reason.includes('linked objective has changed')));
});
