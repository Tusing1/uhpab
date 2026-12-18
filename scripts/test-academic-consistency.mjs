import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {DOMParser} from '@xmldom/xmldom';
const outfile=resolve('tmp/consistency-tests.mjs');
await build({stdin:{contents:'export * from "@/lib/academicConsistency"; export * from "@/lib/studentPlan";',resolveDir:process.cwd()},outfile,bundle:true,platform:'node',format:'esm',packages:'external',alias:{'@':resolve('src')},define:{'import.meta.env':'{}'}});
const {academicConsistency,studentPlan}=await import(pathToFileURL(outfile));
globalThis.DOMParser=DOMParser;
function run(chapters,type='proposal'){
  const before=JSON.stringify(chapters);
  const plan=studentPlan({title:'Study',chapters},type);
  const result=academicConsistency(plan,chapters,type);
  assert.equal(JSON.stringify(chapters),before);
  assert.ok(result.findings.every(f=>f.targets.length && f.targets.every(s=>plan.steps.includes(s))));
  return result.findings.map(f=>f.rule);
}
const table=rows=>'<table>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</table>';
const cost=(value,total)=>table([['Item','Quantity','Rate','Cost'],['Printing','4 pages','2,000',value],['Total','','',total]]);
const draft={chapter3:{studyVariables:'Score A1-A2. Incorrect/blank (0).',sampleSize:'97 usable responses or 108 invitations.',dataCollection:'Up to 108 invitations.',inclusionExclusion:'In the past four weeks.'},appendices:{tools:'Sessions preceding the last four weeks. Blanks are excluded. '+table([['A1','Question']])+' A1:Y',budget:cost('8,000','8,000'),informationSheets:'[Contact Placeholder]'}};
assert.deepEqual(run(draft),['missing-values','recall','instrument','key','placeholder']);
const clean=structuredClone(draft);
clean.chapter3.studyVariables='Score A1-A2. Exclude blanks.';
clean.appendices.tools='In the past four weeks. Blanks are excluded. '+table([['A1','Question'],['A2','Question']])+' A1:Y A2:N';
clean.appendices.informationSheets='The previous 4 weeks.';
assert.deepEqual(run(clean),[]);
const mixed={chapter1:{specificObjectives:'To assess attendance in March 2027.'},chapter3:{inclusionExclusion:'Students aged 18 years or older.',dataCollection:'Data collection will take place in June 2027.',studyVariables:'Use P1 to P3.'},appendices:{informationSheets:'Students aged 16 years or older.',tools:table([['P1'],['P3']])}};
for(const rule of ['minimum-age','study-month','instrument'])assert.ok(run(mixed).includes(rule));
const displays=['Table','Figure','Table'].map(type=>({type,objectiveKey:'objective2'}));
assert.ok(run({_tableFigureRegister:displays},'report').includes('objective-displays'));
assert.ok(!run({_tableFigureRegister:displays.slice(0,2)},'report').includes('objective-displays'));
for(const [field,value,rule] of [['budget',cost('7,000','7,000'),'budget'],['budget',cost('8,000','7,000'),'budget'],['budget',cost('unknown','8,000'),'budget-format'],['informationSheets','Within the last six weeks','window'],['tools',table([['A1'],['A1'],['A2']]),'instrument']]){
  assert.deepEqual(run({...clean,appendices:{...clean.appendices,[field]:value}}),[rule]);
}
assert.deepEqual(run({...clean,chapter3:{...clean.chapter3,dataCollection:'Up to 120 invitations.'}}),['recruitment']);
assert.ok(run({chapter1:{specificObjectives:'1. To describe attendance.\n2. To assess knowledge.',researchQuestions:'1. What is attendance?'}}).includes('structure'));
assert.deepEqual(run({chapter3:{studyDesign:'Descriptive survey'},chapter1:{specificObjectives:'To prove the effect of attendance.'}},'report'),['causality']);
assert.deepEqual(run({chapter3:{studyDesign:'Descriptive survey'},chapter1:{specificObjectives:'To describe attendance.'}},'report'),[]);
assert.deepEqual(run({}),[]);
const planned={chapter2:{body:'The study will assess students. A review of training.'}};
assert.ok(run(planned,'report').includes('proposal-language'));
assert.ok(!run(planned,'proposal').includes('proposal-language'));
assert.ok(run(planned,'report').includes('local-gap'));
assert.ok(run(planned,'report').includes('literature-comparison'));
assert.ok(!run({chapter2:{body:'Future research will compare these results.'}},'report').includes('proposal-language'));
assert.ok(run({chapter5:{recommendations:'The results should be used to improve practice.'}},'report').includes('recommendation-plan'));
assert.ok(!run({chapter5:{recommendations:'The clinical tutor should review attendance using the register before each session.'}},'report').includes('recommendation-plan'));
console.log('Academic consistency checks passed');
