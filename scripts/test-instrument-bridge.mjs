import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {build} from 'esbuild';
import {unzipSync, strFromU8} from 'fflate';

import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const libs = ['instrumentBridge', 'researchInstrument', 'studyData'];
const {outputFiles} = await build({
  stdin: {contents: libs.map(n => 'export * from "@/lib/' + n + '"').join('\n') + '\nexport {default as Bridge} from "@/components/research/InstrumentBridge"', resolveDir: process.cwd()},
  jsx: 'automatic', write: false, bundle: true, format: 'esm', platform: 'node',
  // An in-memory module needs absolute URLs for external packages.
  plugins: [{name: 'external-urls', setup(builder) {
    builder.onResolve({filter: /^(?:[\w-]|@[^/])/}, ({path}) =>
      ({path: import.meta.resolve(path), external: true}));
  }}],
  alias: {'@': resolve('src')}, define: {'import.meta.env': '{}'}, loader: {'.ttf': 'empty'},
});
const a = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

const title = 'Transport to school among students at Lakeview College';
const objectives = ['To assess knowledge of bus routes among students.', 'To determine access to transport among students.'];
const chapters = {chapter1: {specificObjectives: objectives.join('\n')}, _objectiveCount: 2};
const preview = (c, type = 'proposal') => a.instrumentBridge(c, title, type);
const first = preview(chapters);
assert.equal(first.source, 'starters');
assert.deepEqual(first, preview(structuredClone(chapters)));
assert.deepEqual(first.items.map(q => q.objective), objectives);
assert.match(first.items[0].prompt, /bus routes/);
assert.match(first.items[1].prompt, /transport/);
assert.equal(preview({}).items.length, 0);
assert.equal(preview({chapter1: {specificObjectives: objectives[0] + '\n' + objectives[0]}}).items.length, 0);
const existing = [{...first.items[0], code: 'q1'}];
const base = {...chapters, _dataQuestions: existing};
assert.deepEqual(preview(base).items.map(q => q.code), ['Q2']);
console.log('PASS deterministic starters and existing coverage');
const walk = preview({...chapters,chapter1:{specificObjectives:'To determine practical attendance among Kito nursing trainees in July 2026.\nTo describe scheduling barriers among Kito nursing trainees in July 2026.'}});
assert.deepEqual(walk.items[0].options,[]);
assert.match(walk.items[0].prompt,/July 2026/);
assert.match(walk.items[1].prompt,/scheduling barriers/);
assert.ok(!walk.items[1].options.includes('Very positive'));
assert.match(walk.messages.join(),/not a rate/);
const kap=preview({...chapters,chapter1:{specificObjectives:'To assess attitudes towards public transport among trainees.\nTo determine use of public transport among trainees in March 2026.'}});
assert.ok(kap.items[0].options.includes('Neutral'));
assert.match(kap.items[1].prompt,/How many times.*March 2026/);

const question = (objective, text, response, options = []) => ({id: text, objective, text, response, options});
const tool = {
  kind: 'questionnaire', version: 1, instructions: 'Fictional student instrument.',
  objectiveSignature: a.instrumentSignature({title, chapters, progress: {}}, 'proposal'),
  questions: [
    question(1, 'Which service did you use?', 'single', ['Bus', 'Taxi', 'Neither']),
    question(2, 'How many minutes did you wait?', 'number'),
    question(0, 'Class year?', 'number'),
    question(1, 'Describe your trip.', 'text'),
    question(2, 'Choose all routes.', 'multiple', ['East', 'West']),
    question(3, 'How many trips?', 'number'),
    question(1, 'Select a route.', 'single', []),
    question(1, 'Which service did you use?', 'single', ['Bus', 'Taxi']),
    question(1, 'What is your phone number?', 'number'),
  ],
};
const project = {...base, _researchInstrument: tool};
const copy = structuredClone(project);
const draft = preview(project);
const expanded=a.instrumentBridge(project,title,'proposal',true);
assert.deepEqual(expanded.items.slice(-2).map(q=>q.options),[['Yes','No'],['Yes','No']]);
assert.match(expanded.items.at(-1).prompt,/West/);
assert.equal(draft.source, 'instrument');
assert.deepEqual(draft.items, [
  {code: 'Q2', objective: objectives[0], prompt: tool.questions[0].text, options: ['Bus', 'Taxi', 'Neither']},
  {code: 'Q3', objective: objectives[1], prompt: tool.questions[1].text, options: []},
]);
assert.equal(draft.messages.length, 7);
for (const reason of ['demographics', 'open text', 'multiple selections', 'objective is missing', 'already', 'identifiers'])
  assert.ok(draft.messages.join(' ').includes(reason), reason);
assert.deepEqual(preview({...base, _studyContext: {_researchInstrument: JSON.stringify(tool)}}, 'report'), draft);
assert.equal(preview({...project, _dataQuestions: [...existing, ...draft.items]}).items.length, 0);
assert.ok(a.bridgeQuestionError({...draft.items[0], code: 'Q1'}, existing, objectives));
assert.ok(a.bridgeQuestionError({...draft.items[0], options: ['Taxi','taxi']}, existing, objectives));
draft.items[0].options.reverse();
assert.deepEqual(project, copy);
console.log('PASS saved and legacy instruments, ordering, unsupported items, validation and no mutation');

const full = Array.from({length: 79}, (_, i) => ({...existing[0], code: 'C' + i, prompt: 'Trip ' + i}));
assert.equal(preview({...project, _dataQuestions: full}).items.length, 0);
assert.equal(preview({...project, _dataQuestions: full.slice(1)}).items.length, 1);
assert.match(preview({...project, _researchInstrument: {...tool, kind: 'interview'}}).messages.join(), /Interview/);
assert.equal(preview({...base, _studyContext: {_researchInstrument: '{'}}).items.length, 0);
assert.match(a.instrumentBridge(project, 'Changed title', 'proposal').messages.join(), /stale/);
assert.equal(preview({...project, chapter1: {specificObjectives: [...objectives].reverse().join('\n')}}).items.length, 0);
assert.match(preview({...project, _dataQuestions: [{...existing[0], objective: 'Old objective'}]}).messages.join(), /stale/);
console.log('PASS stale, malformed, interview and capacity safeguards');

function render(chapters, disabled) {
  return renderToStaticMarkup(createElement(a.Bridge, {chapters, title, type: 'proposal', disabled,
    save: () => assert.fail('No automatic acceptance')}));
}
const html = render(project, false);
assert.match(html, /not a validated instrument/);
assert.equal(html.match(/type="checkbox"/g)?.length, 4);
assert.match(html,/East/);
assert.match(html,/West/);
assert.doesNotMatch(html, /checked=/);
assert.match(html, /<button[^>]*disabled[^>]*>Add selected questions \(0\)/);
assert.match(render(chapters, true), /<fieldset disabled/);
assert.doesNotMatch(render({...project, _researchInstrument: {...tool, objectiveSignature: 'old'}}, false), /<button/);
console.log('PASS manual review, editable fields and disabled controls');
