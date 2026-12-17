import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import JSZip from 'jszip';

const bundle = await build({
  stdin: { contents: "export * from './src/lib/reportDefence'; export * from './src/lib/responseAnalysis'; export { interpretation } from './src/lib/studyData';", resolveDir: resolve('.') },
  bundle: true, write: false, platform: 'node', format: 'cjs', alias: { '@': resolve('src') },
});
const mod = { exports: {} };
new Function('module', 'require', bundle.outputFiles[0].text)(mod, createRequire(import.meta.url));
const { buildReportDefence, publishAnalysis, interpretation } = mod.exports;
const title = 'Access to academic resources among nursing students at Example College (synthetic study)';
const objectives = ['Identify the primary sources of academic materials used by nursing students.',
  'Describe the barriers students encounter when accessing academic materials.'];
function fixture(many = false) {
  const measures = [
    ['Primary source of study materials', ['College library', 'Online journals', 'Course handouts', 'Other'], [42, 27, 17, 4]],
    ['Main barrier to accessing study materials', ['Internet costs', 'Limited opening hours', 'Unavailable materials', 'Travel time', 'No barrier'], [35, 24, 18, 12, 7]],
  ];
  if (many) measures[1] = ['Barrier categories', Array.from({length: 12}, (_, i) => 'Category ' + (i + 1)), [19, 11, 10, 9, 9, 8, 8, 7, 6, 5, 4, 0]];
  const questions = measures.map(([prompt, options], i) => ({ code: 'Q' + (i+1), prompt, options, objective: objectives[i] }));
  questions.push({code:'Q3', prompt:'Weekly library visits', options:[], objective:objectives[0]});
  const findings = questions.map(({code, prompt, options, objective}, i) => {
    const counts = measures[i]?.[2] ?? [];
    const valid = counts.reduce((a,b) => a+b, 0) || 100;
    const rows = options.map((label,j) => ({label, frequency:counts[j], percentage:Number((100*counts[j]/valid).toFixed(1))}));
    const f = {code, objective, number:objectives.indexOf(objective)+1, measure:prompt, rows, valid, total:100, missing:100-valid};
    return {...f, summary:interpretation({...f, invalid:[], stats: i===2 ? {mean:2.6,median:2,min:0,max:7,sd:1.2} : null})};
  });
  return publishAnalysis({_dataQuestions:questions, _objectiveCount:2, chapter1:{specificObjectives:objectives.join('\n')},
    chapter4:{objectiveFindings:'UNTRUSTED_SOURCE'}, chapter5:{
      discussion:'<p>The college library was the most frequently reported primary source of materials.</p><p>Internet costs were the most common access barrier among valid responses.</p>',
      conclusions:'<p>Students relied on both physical &amp; digital study resources.</p>',
      recommendations:'<ol><li>College management should review internet access costs for students.</li><li>Library staff should assess demand for extended opening hours.</li></ol>',
      implications:'[Add implications]', other:'UNRELATED_FIELD',
    }},findings,'bar');
}
const chapters = fixture();
const simulation = await buildReportDefence('Renamed report', {...chapters,responseDataOrigin:'simulated'});
const simulatedDeck = await JSZip.loadAsync(await simulation.arrayBuffer());
const slidesWithNotice = simulatedDeck.file(/^ppt\/slides\/slide\d+\.xml$/);
assert.ok(slidesWithNotice.length > 1);
for (const slide of slidesWithNotice) assert.match(await slide.async('string'), /SIMULATED DATA ONLY/);
const before = structuredClone(chapters);
await assert.rejects(buildReportDefence(title, {}), /analysis/i);
const stale = structuredClone(chapters);
stale._dataQuestions[0].prompt = 'Changed';
await assert.rejects(buildReportDefence(title, stale), /analysis/i);
async function inspect(blob) {
  assert.match(blob.type, /presentationml/);
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const slides = await Promise.all(zip.file(/^ppt\/slides\/slide\d+\.xml$/).map(file=>file.async('string')));
  for (const xml of slides) {
    assert.doesNotMatch(xml, /normAutofit|spAutoFit|UNTRUSTED_SOURCE|UNRELATED_FIELD|Add implications|proposal/i);
    for (const [,x,y,w,h] of xml.matchAll(/<a:off x="(-?\d+)" y="(-?\d+)"\/>\s*<a:ext cx="(\d+)" cy="(\d+)"\/>/g)) {
      assert.ok(+x>=0 && +y>=0 && +x + +w <= 12192002 && +y + +h <= 6858002);
    }
  }
  const all = slides.join(' ');
  assert.match(all,/name="Percentage"/);
  const content = all.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
  for (const text of ['46.7%', 'Mean 2.6', 'Missing: 10', 'Internet costs', 'Discussion of findings', 'Conclusions', 'Recommendations']) assert.ok(content.includes(text), text);
  return content;
}
const sample = await buildReportDefence(title, chapters);
await inspect(sample);
assert.deepEqual(chapters, before);
const long = fixture(true);
long.chapter5.recommendations = 'Review access to resources. '.repeat(90) + 'Final paragraph.';
const result = await inspect(await buildReportDefence(title, long));
assert.ok(result.includes('Category 12') && result.includes('Final paragraph.') && result.includes('CONTINUED'));
if (process.argv.includes('--sample')) {
  await mkdir('tmp/phase20', {recursive:true});
  await writeFile('tmp/phase20/report-defence.pptx',new Uint8Array(await sample.arrayBuffer()));
}
console.log('PASS report defence: synthetic analysis, stale guard, editable slides, bounds and pagination');
