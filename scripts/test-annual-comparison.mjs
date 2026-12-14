import assert from 'node:assert/strict';
import {build} from 'esbuild';
const js=await build({entryPoints:['src/lib/annualComparison.ts'],write:false,format:'esm'});
const {annualComparison}=await import('data:text/javascript;base64,'+Buffer.from(js.outputFiles[0].contents).toString('base64'));
const header='Year,DTP1,DTP3\n';
const csv=header+'2014,93,85\n2015,97,89\n2019,96,93\n2023,95,91';
assert.deepEqual(annualComparison(csv).rows.map(r=>r.gap),[8,8,3,4]);
assert.deepEqual(annualComparison(csv),annualComparison(csv.replaceAll(',','\t')));
assert.equal(annualComparison(header+'2019,25.5%,26.8%\n2020,100,0').rows[0].gap,-1.3);
for(const row of ['2014,1,2','2013,1,2','2015,102,10','2015,3,','2015,1,2,4','2015,20,-3','2015,NaN,4']){
  assert.throws(()=>annualComparison(header+'2014,93,85\n'+row));
}
assert.throws(()=>annualComparison(csv.replace('DTP3','dtp1')));
console.log('PASS annual comparison: paired percentages, missing years, negative differences and malformed inputs');
