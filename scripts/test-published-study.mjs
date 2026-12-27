import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const outfile=resolve('tmp/published-study/checks.mjs');
await build({stdin:{contents:['manuscriptCorrection','academicMethods','proposalBatches','findingCheck','publicStudies','annualComparison'].map(n=>'export * from "@/lib/'+n+'"').join('\n'),resolveDir:process.cwd()},outfile,bundle:true,platform:'node',packages:'external',format:'esm',alias:{'@':resolve('src')},define:{'import.meta.env':'{}'},loader:{'.ttf':'empty'}});
const a=await import(pathToFileURL(outfile));
// WHO/UNICEF Uganda WUENIC 2023 revision, Estimate rows, pp. 4 and 5.
const csv=`Year,DTP1,DTP3
2012,92,83
2013,92,84
2014,93,85
2015,97,89
2016,99,93
2017,99,94
2018,97,93
2019,96,93
2020,94,89
2021,97,91
2022,94,89
2023,95,91`;
const focus=['annual first-dose DTP coverage','annual third-dose DTP coverage','annual percentage-point gap between first- and third-dose DTP coverage'];
const list=(items)=>items.map((s,i)=>'<p>'+'i'.repeat(i+1)+'. '+s+' among surviving infants in Uganda from 2012 to 2023').map(s=>s+(s.includes('What')?'?':'.')+'</p>').join('');
const specificObjectives=list(focus.map((s,i)=>(i===2?'To determine the ':'To describe ')+s));
const questions=focus.map(s=>'What was the '+s);
const chapters={chapter1:{specificObjectives,researchQuestions:list(questions)},_publishedData:true,_annualSeries:csv};
for(const type of ['report','proposal']){
  a.assertManuscriptExportable({type,chapters});
  assert.throws(()=>a.assertManuscriptExportable({type,chapters:{chapter1:{specificObjectives,researchQuestions:list(questions.slice().reverse())}}}),/Research questions/);
}
assert.deepEqual(a.annualComparison(csv).rows.map(r=>r.gap),[9,8,8,8,6,5,4,3,5,6,5,4]);
const report=a.academicMethods(chapters,'chapter5','discussionOfFindings','report');
assert.ok(report.findings);
assert.match(report.prompt,/2023: DTP1 95%, DTP3 91%, gap 4 percentage points/);
assert.doesNotMatch(a.academicMethods(chapters,'chapter3','studyDesign','proposal').prompt,/DTP1 95%/);
assert.match(a.proposalBatches(4,'DTP vaccine coverage','', '',[],true)[0].prompt,/unfilled document extraction sheet/);
const finding='DTP1 coverage was 95% in 2023. DTP3 coverage was 91% in 2023.';
assert.equal(a.findingIssue('DTP1 coverage was 95% in 2023.',finding),'');
assert.ok(a.findingIssue('DTP3 coverage was 95% in 2023.',finding));
assert.ok(a.topicPhrases('DTP vaccine coverage among surviving infants in Uganda').includes('dtp3'));
console.log('PASS Uganda WUENIC: Roman lists, order, dose identity, 12 published pairs, proposal and report boundaries');
