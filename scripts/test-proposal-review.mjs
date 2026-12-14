import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const output=resolve('tmp/review-tests.mjs');
await build({stdin:{resolveDir:process.cwd(),contents:[
  'export * from "@/lib/researchCitations";',
  'export * from "@/lib/manuscriptContent";',
  'export * from "@/lib/manuscriptTableLayout";',
  'export * from "@/lib/proposalNotes";'
].join('\n')},alias:{'@':resolve('src')},format:'esm',platform:'node',packages:'external',bundle:true,outfile:output,define:{'import.meta.env':'{}'}});
const {draftWarnings,extractResearchCitations,manuscriptColumnWidths,readNotesDraft,proposalGroups}=await import(pathToFileURL(output));
for(const [text,author] of [
  ['While the Ministry of Health (2025)','Ministry of Health'],
  ["World Health Organization's (2025)",'World Health Organization'],
  ['Although Twinomugisha et al. (2026)','Twinomugisha et al.'],
  ['Bülbül Maraş and Kocaçal (2024)','Bülbül Maraş and Kocaçal']
]) assert.equal(extractResearchCitations(text)[0]?.author,author);
assert.throws(()=>readNotesDraft(proposalGroups[0],'{}','',[]));
assert.throws(()=>readNotesDraft(proposalGroups[1],JSON.stringify({introduction:'<script>alert(1)</script>',body:'text'}),'',[]));
assert.ok(draftWarnings('blank missing','incorrect/blank (0)').length);
assert.ok(draftWarnings('within preceding four weeks','shifts preceding the last four weeks').length);
assert.deepEqual(draftWarnings('blank missing','blank responses are missing'),[]);
const widths=manuscriptColumnWidths([['Item','Question','Y','N','U'],['K1','Before touching a patient','','','']]);
assert.equal(widths.reduce((n,w)=>n+w),9026);
assert.ok(widths[1]>widths[2]*4);
console.log('PASS reference parsing, questionnaire layout, draft screening and warning cases');
const {cleanManuscriptSection}=await import(pathToFileURL(output));
const pasted='<h3>Page A</h3><h3><p>Instructions</p><table><tr><td>P1</td><td>Never</td></tr></table></h3>';
const cleaned=cleanManuscriptSection(pasted,'Tools','appendices','tools').html;
assert.match(cleaned,/<h3>Page A<\/h3><p>Instructions<\/p><table>/);
assert.match(cleaned,/<td>P1<\/td>/);
