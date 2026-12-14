import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { createRequire } from 'node:module';

const source = buildSync({
  stdin: {
    contents: "export {responseBatch} from './responseBatch'; export {dataset, summarise, interpretation} from './studyData';",
    resolveDir: process.cwd() + '/src/lib',
  },
  bundle: true, platform: 'node', packages: 'external', format: 'cjs', write: false,
});
const mod = { exports: {} };
new Function('module', 'require', source.outputFiles[0].text)(mod, createRequire(import.meta.url));
const { responseBatch, dataset, interpretation, summarise } = mod.exports;

const objective = 'Assess uptake';
const second = 'Measure waiting time';
const choice = { code: 'Q1', objective, prompt: 'Used the service?', options: ['Yes', 'No', 'Unsure'] };
const numeric = { code: 'Q2', objective: second, prompt: 'Minutes waited', options: [] };
const chapters = { chapter1: { specificObjectives: '<ol><li>Assess uptake.</li><li>Measure waiting time</li></ol>' }, _dataQuestions: [choice, numeric] };
const data = dataset([
  ['record_id', 'q2', 'Q1'],
  ['private01', ' 3.5 ', '1'], ['private02', '-99', 'NO'], ['private03', '5', 'yes'], ['private04', '2', ''],
]);
const initial = JSON.stringify({ chapters, data });
const batch = responseBatch(chapters, data, '-99');
assert.deepEqual(batch.errors, []);
assert.equal(batch.findings.length, 2);
const [a, b] = batch.findings;
assert.deepEqual(a, {
  code: 'Q1', objective: 'Assess uptake.', number: 1, measure: choice.prompt,
  summary: interpretation(summarise(data, 2, false, '-99', choice.options)),
  valid: 3, missing: 1, total: 4, rows: [
    { label: 'Yes', frequency: 2, percentage: 66.7 },
    { label: 'No', frequency: 1, percentage: 33.3 },
    { label: 'Unsure', frequency: 0, percentage: 0 },
  ],
});
assert.deepEqual(b, {
  code: 'Q2', objective: second, number: 2, measure: numeric.prompt,
  summary: interpretation(summarise(data, 1, true, '-99')), valid: 3, missing: 1, total: 4, rows: [],
});
assert.ok(batch.warnings.length);
assert.doesNotMatch(JSON.stringify(batch), /private/);
assert.equal(JSON.stringify({ chapters, data }), initial);
const anonymous = responseBatch(chapters, dataset([['Q1','Q2'],['2','0']]), '');
assert.deepEqual(anonymous.errors, []);
assert.ok(anonymous.warnings.some(w => w.includes('record_id')));
assert.equal(anonymous.findings[1].valid, 1);
assert.equal(responseBatch({ ...chapters, _dataQuestions: [choice, { ...numeric, objective }] }, data, '-99').findings.length, 2);

function reject(sheet = data, questions = chapters._dataQuestions, missing = '-99', project = chapters) {
  const result = responseBatch({ ...project, _dataQuestions: questions }, sheet, missing);
  assert.ok(result.errors.length, 'Expected a batch error');
  assert.deepEqual(result.findings, []);
  assert.doesNotMatch(JSON.stringify(result), /private|hidden-value/i);
}
for (const code of ['yes', ' No ', '1', '2.0', '03', 'Total']) reject(data, undefined, code);
for (const patch of [
  { response: 'text' }, { type: 'multiple' }, { options: null }, { objective: 'Old objective' },
  { code: 'q2' }, { prompt: 'Full name' }, { prompt: 'Phone number?' }, { prompt: '<b>Unsafe</b>' },
  { prompt: 'Name of the participant' }, { prompt: 'PatientID' }, { prompt: 'Free text response' },
  { options: ['No','no'] }, { options: ['Yes','Grand Total'] }, { options: ['No','=hidden-value'] },
  { options: ['2','1'] }, { options: ['Yes','a'.repeat(101)] },
]) reject(data, [{ ...choice, ...patch }, numeric]);
reject(data, []);
reject(data, [null]);
reject(data, undefined, '', { chapter1: { specificObjectives: [objective,objective,second].join('\n') } });
for (const headers of [['Q1','Q1'], ['Q1','hidden-value'], ['Q1'], ['Q1','Q2','email']]) {
  reject({ headers, rows: [headers.map(() => '1')], trimmed: 0 });
}
for (const row of [
  ['private01','3','1'], ['Total','5','1'], ['Grand_Total','5','1'], ['private05','hidden-value','2'],
  ['private05','3','hidden-value'], ['private05','3','4'], ['private05','3','1;2'],
  ['private05','3','=hidden-value'], ['private05','3'], ['private05','',''], ['private05','-99.0','1'],
]) reject({ ...data, rows: [...data.rows, row] });
reject({ ...data, rows: [] });
reject({ ...data, rows: [['private01','-99','1']] });
reject({ ...data, rows: [['private01','5','']] });
console.log('Response batch aggregate, validation and privacy checks passed.');
