import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const bundle = await build({
  entryPoints: [fileURLToPath(new URL('../src/lib/resultPresentation.ts', import.meta.url))],
  bundle: true, write: false, format: 'esm', platform: 'node',
});
const { resultData, chartPng } = await import('data:text/javascript;base64,' +
  Buffer.from(bundle.outputFiles[0].contents).toString('base64'));

function rows(counts) {
  return resultData(counts.map((frequency, i) => ({ label: 'Category ' + (i + 1), frequency })));
}

async function render(data, pie) {
  const text = [];
  const original = globalThis.document;
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, 'canvas');
      const canvas = createCanvas(1, 1);
      const ctx = canvas.getContext('2d');
      const draw = ctx.fillText.bind(ctx);
      ctx.fillText = (value, x, y, ...rest) => {
        assert.equal(rest.length, 0, 'no horizontal text compression');
        const w = ctx.measureText(value).width;
        const left = x - (ctx.textAlign === 'right' ? w : ctx.textAlign === 'center' ? w / 2 : 0);
        const size = Number(ctx.font.match(/(\d+)px/)[1]);
        assert.ok(left >= 0 && left + w <= 900 && y >= size / 2 && y + size / 2 <= 540, value);
        for (const other of text) {
          if (Math.abs(other.y - y) >= (size + other.size) / 2) continue;
          assert.ok(other.right <= left || other.left >= left + w, value + ' overlaps ' + other.value);
        }
        text.push({ value, left, right: left + w, y, size });
        draw(value, x, y);
      };
      return canvas;
    },
  };
  let png;
  try {
    png = chartPng(data, pie);
  } finally {
    if (original === undefined) delete globalThis.document;
    else globalThis.document = original;
  }
  assert.ok(png instanceof Uint8Array);
  const image = await loadImage(Buffer.from(png));
  assert.equal(image.width * 324, image.height * 540);
  assert.ok(image.width >= 1800);
  const ctx = createCanvas(540, 324).getContext('2d');
  ctx.drawImage(image, 0, 0, 540, 324);
  const pixels = ctx.getImageData(0, 0, 540, 324).data;
  let dark = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i] !== pixels[i+1] || pixels[i] !== pixels[i+2] || pixels[i+3] !== 255)
      assert.fail('Expected opaque grayscale pixels');
    if (pixels[i] < 149) dark++;
  }
  assert.ok(dark > 3000, 'blank or low-contrast print image');
  const strings = text.map(t => t.value);
  assert.ok(strings.includes('N = ' + data.reduce((sum, r) => sum + r.frequency, 0)));
  for (const r of data) {
    const ratio = r.frequency / data.reduce((sum, row) => sum + row.frequency, 0);
    const share = ratio > 0 && ratio < 0.0005 ? '<0.1' :
      ratio < 1 && ratio >= 0.9995 ? '>99.9' : r.percentage;
    const value = r.frequency + ' (' + share + '%)';
    assert.equal(strings.filter(s => s === value).length, data.filter(d => d.frequency === r.frequency).length);
  }
  const labelX = text.find(t => t.value === 'Category').left;
  const printed = text.filter(t => t.left === labelX && t.y > 50).map(t => t.value).join('');
  assert.equal(printed.replace(/\s/g, ''), data.map(r => r.label).join('').replace(/\s/g, ''));
  return { text, pixels };
}

for (const pie of [false, true]) {
  const kind = pie ? 'pie' : 'bar';
  test(kind + ': ten complete labels, including wide unbroken text and large counts', async () => {
    const data = rows([0, 1, 2, 3, 4, 5, 6, 7, 1234567890123456, 3456789012345678]);
    data[0].label = 'W'.repeat(38);
    data[1].label = 'Access to routine outpatient services';
    await render(data, pie);
  });
  test(kind + ': zeros and one positive category', async () => {
    const { text } = await render(rows([0, 9, 0]), pie);
    if (pie) {
      assert.equal(text.filter(t => t.value === '2').length, 2);
      assert.equal(text.filter(t => t.value === '1').length, 1);
    }
  });
  test(kind + ': equal shares and one-decimal rounding', async () => {
    const { text } = await render(rows([1, 1, 1]), pie);
    assert.equal(text.filter(t => t.value === '1 (33.3%)').length, 3);
  });
}

test('pie: clustered tiny slices have separate numbered keys', async () => {
  const { text } = await render(rows([1, 1, 1, 1, 1, 1, 1, 1, 1, 99991]), true);
  assert.equal(text.filter(t => t.value === '1 (<0.1%)').length, 9);
  assert.ok(text.some(t => t.value === '99991 (>99.9%)'));
  for (let i = 1; i <= 10; i++) assert.equal(text.filter(t => t.value === String(i)).length, 2);
});

test('bar: printed lengths are proportional with no false bar at zero', async () => {
  const { pixels, text } = await render(rows([0, 4, 8]), false);
  const lengths = text.filter(t => t.value.startsWith('Category ')).map(({ y }) => {
    let length = 0;
    for (let x = 90; x < 430; x++) if (pixels[4 * (Math.floor(y * 0.6) * 540 + x)] < 149) length++;
    return length;
  });
  assert.ok(lengths[0] <= 1 && lengths[1] > 50 && Math.abs(lengths[2] - 2 * lengths[1]) <= 2);
});

test('invalid counts and unsupported sizes fail before canvas creation', () => {
  for (const counts of [[0, 0], [1], [1, -1], [1, 1.5], [1, Number.MAX_SAFE_INTEGER]])
    assert.deepEqual(rows(counts), []);
  assert.throws(() => chartPng(rows(Array(11).fill(1)), true), /table/i);
  assert.throws(() => chartPng([{ ...rows([1, 2])[0], label: 'x'.repeat(39) }], false), /table/i);
  assert.throws(() => chartPng(rows([1, 2]).map(r => ({ ...r, frequency: 0 })), true), /frequencies/i);
});
