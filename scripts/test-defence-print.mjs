import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import JSZip from 'jszip';

// Bundle in memory: no browser, user projects or temporary slide files.
const bundle = await build({
  stdin: { contents: "export * from './src/lib/defenceSlides'; export * from './src/lib/defenceSlidesExport';", resolveDir: resolve('.') },
  alias: { '@': resolve('src') }, bundle: true, write: false, platform: 'node', format: 'cjs',
});
const mod = { exports: {} };
new Function('module', 'require', bundle.outputFiles[0].text)(mod, createRequire(import.meta.url));
const { defenceSlideLayout, DEFENCE_SLIDE_LAYOUT: page, createDefenceDeck, emptyDefenceFacts, buildDefencePptx } = mod.exports;
const deck = createDefenceDeck(emptyDefenceFacts(), { sourceName: 'Synthetic layout check', durationMinutes: 10, testData: true });

function check(plan) {
  assert.deepEqual(plan.issues, []);
  for (const box of [plan.title, plan.logo, ...plan.bullets, ...plan.surfaces]) {
    assert.ok(box.x >= 0 && box.y >= 0 && box.w > 0 && box.h > 0);
    assert.ok(box.x + box.w <= page.width + 1e-6 && box.y + box.h <= page.height + 1e-6);
  }
  plan.bullets.forEach((a, i) => {
    assert.ok(a.y > plan.divider.y && a.y + a.h <= page.bodyBottom + 1e-6 && a.fontSize >= 18);
    for (const b of plan.bullets.slice(i + 1))
      assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
  });
}
deck.slides.map(defenceSlideLayout).forEach(check);
const layout = bullets => defenceSlideLayout({ ...deck.slides[1], bullets }, 1);
const labels = ['Site A: 0%', 'Site B: 37.5%', 'Site C: 100%'];
const chart = layout(labels);
check(chart);
const width = name => chart.surfaces.find(s => s.name === name)?.w;
assert.equal(width('Percentage bar 1'), undefined);
assert.equal(width('Percentage bar 2'), width('Percentage scale 2') * 0.375);
assert.equal(width('Percentage bar 3'), width('Percentage scale 3'));
for (const bad of ['Site B: 110%', 'Site B: <30%', 'Site B: 20-30%', 'Site B: 35% (Test, 2025)', 'Site A: 40%']) {
  assert.ok(!layout([labels[0], bad]).surfaces.some(s => s.name?.startsWith('Percentage')));
}
deck.slides[1] = { ...deck.slides[1], role: 'qa-1', bullets: labels };
const before = JSON.stringify(deck);
const bytes = await (await buildDefencePptx(deck)).arrayBuffer();
if (process.argv.includes('--sample')) {
  const {mkdirSync,writeFileSync}=await import('node:fs');
  mkdirSync('tmp/phase19',{recursive:true});
  writeFileSync('tmp/phase19/defence.pptx', new Uint8Array(bytes));
}
const zip = await JSZip.loadAsync(bytes);
const xml = await zip.file('ppt/slides/slide2.xml').async('string');
assert.match(xml, /name="Percentage bar 2"/);
for (const text of labels) assert.ok(xml.includes('<a:t>' + text + '</a:t>'));
assert.equal(JSON.stringify(deck), before);
console.log('PASS defence geometry, percentage scales, exclusions and editable PowerPoint output');
