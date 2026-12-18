import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { buildSync } from 'esbuild';
import { DOMParser } from '@xmldom/xmldom';
import { strFromU8, unzipSync } from 'fflate';

const modules = ['responseAnalysis','responseBatch','studyData','projectPersistence','api','manuscriptPdfModel','manuscriptPdfRuntime'];
const outfile=resolve('tmp/response-origin/test.mjs');
buildSync({
  stdin: { contents: modules.map(name => 'export * from "@/lib/'+name+'"').join('\n'), resolveDir: process.cwd() },
  bundle:true, outfile, platform:'node', format:'esm', packages:'external',
  alias:{'@':resolve('src')}, define:{'import.meta.env':'{}','import.meta.url':'""'}, loader:{'.ttf':'empty'},
});
const a = await import(pathToFileURL(outfile));
globalThis.DOMParser = DOMParser;
const objective = 'To assess attendance among trainees.';
const chapters = {chapter1:{specificObjectives:objective}, _dataQuestions:[
  {objective,code:'Q1',prompt:'Attended?',options:['Yes','No']},
]};
const batch = last => a.responseBatch(chapters,a.parseSurvey('Q1\n1\n'+last),'').findings;
const initial = a.publishAnalysis(chapters,batch(2),'table','simulated');
assert.equal(initial.responseDataOrigin,'simulated');
assert.equal(initial._previousFindings,undefined);
assert.throws(()=>a.publishAnalysis(chapters,batch(2),'table','collected','SIMULATED DATA ONLY: Attendance'),/simulated/i);
const project = {id:'original',userId:'local',title:'Attendance',type:'report',
  createdAt:'2026-12-17',updatedAt:'2026-12-17',progress:a.defaultProjectProgress('report'),chapters:initial};
const copy = a.projectFromDatabase(JSON.parse(JSON.stringify(a.projectToDatabase({...project,id:'copy',title:'Renamed study'}))));
assert.equal(copy.chapters.responseDataOrigin,'simulated');
assert.throws(()=>a.publishAnalysis(copy.chapters,batch(2),'table','collected'),/simulated/i);
assert.throws(()=>a.publishAnalysis({...copy.chapters,responseDataOrigin:'collected'},batch(1),'table','collected'),/simulated/i);
assert.equal(a.publishAnalysis(copy.chapters,batch(2),'bar','simulated')._previousFindings,undefined);
const corrected = a.publishAnalysis(copy.chapters,batch(1),'table','simulated');
assert.deepEqual(corrected._previousFindings,initial._responseAnalysis.findings);
assert.equal(corrected._responseAnalysis.findings[0].rows[0].frequency,2);
const again = a.publishAnalysis(corrected,batch(1),'table','simulated');
assert.deepEqual(again._previousFindings,initial._responseAnalysis.findings);
assert.deepEqual(a.publishAnalysis(again,batch(2),'table','simulated')._previousFindings,corrected._responseAnalysis.findings);

const collected = a.publishAnalysis(chapters,batch(2),'table','collected');
const chapterOnly = {chapter5:{conclusions:'<p><strong>SIMULATED DATA ONLY</strong></p><p>Practice finding.</p>'}};
const restricted = a.retainSimulation(chapterOnly,'Attendance');
assert.equal(restricted.responseDataOrigin,'simulated');
assert.equal(a.retainSimulation({chapter5:{}},'Renamed',restricted).responseDataOrigin,'simulated');
assert.equal(a.isSimulatedResponseData({_tableFigureRegister:[{title:'SIMULATED DATA ONLY: A'}]}),true);
for (const legacy of [{title:'SIMULATED DATA ONLY: Attendance',chapters:{}},{title:'Attendance',chapters:chapterOnly}]) {
  await assert.rejects(a.buildTemplateDocx('report',{...legacy,reviewCopy:false}),/practice only/);
  const safe = await a.buildTemplateDocx('report',legacy);
  const cover = (await a.manuscriptPdfModel(safe,legacy.title,false)).blocks.filter(b=>b.region==='cover');
  assert.match(JSON.stringify(cover),/SIMULATED DATA ONLY/);
  assert.match(JSON.stringify(cover),/REVIEW COPY/);
}
assert.equal(collected.responseDataOrigin,'collected');
for (const data of [copy.chapters,collected]) {
  for (const scope of [undefined,{chapterKey:'chapter4',sectionIds:['objectiveFindings']},{chapterKey:'chapter5',sectionIds:['conclusions']}]) {
    const word = await a.buildTemplateDocx('report',{...copy,chapters:data,reviewCopy:true},scope);
    const xml = strFromU8(unzipSync(new Uint8Array(await word.arrayBuffer()))['word/document.xml']);
    const model = await a.manuscriptPdfModel(word,copy.title,!!scope);
    if (!scope) assert.equal(model.blocks.filter(b=>b.region==='cover').length,4);
    if (process.argv.includes('--pdf') && data.responseDataOrigin==='simulated') {
      const family=['400Regular','700Bold','400Regular_Italic','700Bold_Italic'];
      const fonts=Object.fromEntries(['normal','bold','italics','bolditalics'].map((key,i)=>
        [key,new Uint8Array(readFileSync(resolve('node_modules/@expo-google-fonts/tinos',family[i],'Tinos_'+family[i]+'.ttf')))]));
      const pdf=await a.renderManuscriptPdf(model,fonts);
      execFileSync('python',['-c',"import fitz,sys; d=fitz.open(stream=sys.stdin.buffer.read(),filetype='pdf'); assert 'SIMULATED DATA ONLY' in d[0].get_text()"],
        {input:Buffer.from(await pdf.blob.arrayBuffer())});
    }
    for (const content of [xml,JSON.stringify(model.blocks)]) {
      assert.equal(content.includes('SIMULATED DATA ONLY'),data.responseDataOrigin==='simulated');
    }
  }
}
console.log('PASS batch origin, renamed copies, comparison history, Word and PDF model disclosures');
