import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { onRequestPost } from '../functions/api/deepseek.js';

let revision = 0;
let gemini = 0;
let calls = 0;
let dispatch;
const key = 'sk-student';
const endpoint = 'https://example.test/api/deepseek';
const post = body => onRequestPost({
  request: new Request(endpoint, { method: 'POST', body: JSON.stringify(body) }),
  env: { DEEPSEEK_API_KEY: 'sk-platform' },
});

const original = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (url === '/api/deepseek') return post(JSON.parse(options.body));
  calls++;
  assert.equal(url, 'https://api.deepseek.com/chat/completions');
  assert.equal(options.headers.Authorization, 'Bearer ' + key);
  assert.equal(options.redirect, 'error');
  const payload = JSON.parse(options.body);
  assert.equal(payload.model, 'deepseek-flash');
  assert.equal(payload.tools, undefined);
  assert.deepEqual(payload.messages[1], { role: 'user', content: 'draft' });
  return dispatch();
};

try {
  const source = readFileSync(new URL('../src/lib/personalWritingProvider.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const provider = {};
  const mocks = {
    './studentWriting': {managedWriting:false},
    './aiKeys': { getKeyRevision: () => revision },
    '@/integrations/gemini': { generateContent: async prompt => { gemini++; return prompt; } },
  };
  new Function('exports', 'require', outputText)(provider, name => mocks[name]);
  const { generateWriting, setPersonalDeepSeek, hasPersonalDeepSeek } = provider;
  assert.equal((await post({ prompt: 'draft' })).status, 401);
  assert.equal((await post({ apiKey: key, prompt: ' ' })).status, 400);
  assert.equal(calls, 0);
  assert.equal(await generateWriting('default'), 'default');
  assert.throws(() => setPersonalDeepSeek('invalid'));
  setPersonalDeepSeek(key);
  assert.equal(hasPersonalDeepSeek(), true);
  const success = () => Response.json({ choices: [{ finish_reason: 'stop', message: { content: ' draft text ' } }] });
  dispatch = success;
  assert.equal(await generateWriting('draft'), 'draft text');
  assert.equal(calls, 1);
  for (const failure of [
    ...[401, 402, 429, 503].map(status => () => new Response(key, { status })),
    () => { throw new Error(key); },
    () => Response.json({ choices: [{ finish_reason: 'length', message: { content: 'partial' } }] }),
    () => new Response('invalid'),
  ]) {
    dispatch = failure;
    const before = calls;
    await assert.rejects(generateWriting('draft'), error => !error.message.includes(key) && /No retry/.test(error.message));
    assert.equal(calls, before + 1);
    assert.equal(gemini, 1);
  }
  dispatch = success;
  const pending = generateWriting('draft');
  revision++;
  await assert.rejects(pending, /discarded/);
  assert.equal(hasPersonalDeepSeek(), false);
  assert.equal(await generateWriting('next'), 'next');
  setPersonalDeepSeek(key);
  setPersonalDeepSeek('');
  assert.equal(hasPersonalDeepSeek(), false);
  console.log('Personal writing provider and proxy checks passed.');
} finally {
  globalThis.fetch = original;
}
