import type PptxGenJS from 'pptxgenjs';
import { currentAnalysis, isSimulatedResponseData, type Finding } from './responseAnalysis';
import logo from '@/data/defenceLogo.json';

const W = 13 + 1 / 3, H = 7.5, margin = 0.76, width = W - 2 * margin;
const navy = '103448', teal = '067975', sea = '78E4CD', white = 'FFFFFF', muted = '456272';
const mime = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const placeholder = /\[\[|\[(?:add|insert|enter|write|review|provide|replace|citation needed|verify|your)\b|\b(?:tbd|todo|lorem ipsum|placeholder)\b|^(?:not (?:provided|available|supplied)|n\/a)\.?$/i;
const pad = (n: number) => String(n).padStart(2, '0');

function clean(value: unknown) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\x00-\x1f\xa0]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function paragraphs(value: unknown) {
  if (typeof value !== 'string') return [];
  const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '\u2013', mdash: '\u2014', rsquo: '\u2019' };
  return value.replace(/<(script|style|table|figure)\b[^>]*>[\s\S]*?<\/\1>/gi, '\n')
    .replace(/<\/(?:p|li|div|h[1-6])>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (entity, key: string) => {
      if (!key.startsWith('#')) return entities[key] ?? entity;
      const n = Number(key.slice(1).replace(/^x/i, '0x'));
      return n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : '';
    }).split(/\r?\n/).map(clean).filter(text => text && !placeholder.test(text));
}

// Conservative Arial advances in points. Hard line breaks make pagination
// deterministic even in workers where no browser font measurements exist.
function lines(text: string, inches: number, size: number, bold = false) {
  const capacity = (inches * 72 - 6) / size / (bold ? 1.09 : 1);
  const advance = (c: string) => /[ilI.,:;'!|]/.test(c) ? 0.34 : /[fjrt()]/.test(c) ? 0.46
    : /[mwMW@%]/.test(c) ? 1.05 : /[a-z0-9]/.test(c) ? 0.62 : /[A-Z]/.test(c) ? 0.8 : 1.1;
  const result: string[] = [];
  let line = '', used = 0;
  for (const word of text.split(' ')) {
    const length = Array.from(word).reduce((sum, c) => sum + advance(c), 0);
    if (length > capacity) throw new Error('A word or link is too wide for the report slides. Shorten it or add a word break.');
    if (line && used + 0.33 + length > capacity) {
      result.push(line);
      line = '';
      used = 0;
    }
    used += length + (line ? 0.33 : 0);
    line += (line ? ' ' : '') + word;
  }
  if (line) result.push(line);
  return result;
}

const leading = (size: number) => size * 1.28 / 72;
function text(slide: PptxGenJS.Slide, name: string, content: string[], x: number, y: number,
  w: number, size: number, color = navy, bold = false, align: 'left' | 'right' = 'left') {
  const h = leading(size) * content.length + 0.06;
  if (x + w > W + 0.001 || y + h > H) throw new Error('Report slide content exceeds the available space.');
  slide.addText(content.join('\n'), {
    objectName: name, x, y, w, h, fontFace: 'Arial', fontSize: size, bold, color, align,
    margin: 0, paraSpaceAfter: 0, paraSpaceBefore: 0, lineSpacing: size * 1.28,
    valign: 'top', wrap: false, fit: 'none', isTextBox: true,
  });
  return y + h;
}

function validate(f: Finding) {
  const counts = [f.valid, f.total, f.missing, f.number];
  if (![f.objective, f.measure, f.summary].every(s => clean(s) && !placeholder.test(s))
    || !counts.every(n => Number.isSafeInteger(n) && n >= 0) || !f.valid || !f.number
    || f.valid + f.missing !== f.total || !Array.isArray(f.rows)
    || f.rows.some(r => !clean(r.label) || placeholder.test(r.label) || !Number.isSafeInteger(r.frequency)
      || r.frequency < 0 || !Number.isFinite(r.percentage) || r.percentage < 0 || r.percentage > 100
      || Math.abs(r.frequency / f.valid * 100 - r.percentage) > 0.050001)
    || (f.rows.length && f.rows.reduce((sum, r) => sum + r.frequency, 0) !== f.valid))
    throw new Error('Check the saved analysis labels, counts and percentages before exporting.');
}

export async function buildReportDefence(title: string, chapters: Record<string, any>): Promise<Blob> {
  const findings = [...currentAnalysis(chapters)].sort((a, b) => a.number - b.number);
  if (!findings.length) throw new Error('Save a current response analysis before exporting the report defence.');
  const topic = clean(title);
  const simulated = isSimulatedResponseData(chapters, title);
  if (!topic || placeholder.test(topic)) throw new Error('Enter the confirmed report title before exporting.');
  const objectives = new Map<number, string>();
  for (const f of findings) {
    validate(f);
    if (objectives.has(f.number) && objectives.get(f.number) !== clean(f.objective))
      throw new Error('Resolve conflicting objective numbers in the saved analysis.');
    objectives.set(f.number, clean(f.objective));
  }

  const { default: PowerPoint } = await import('pptxgenjs');
  const pptx = new PowerPoint();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = 'UHPAB Study';
  pptx.title = topic;
  pptx.subject = 'Research report defence';
  pptx.theme = { headFontFace: 'Arial', bodyFontFace: 'Arial' };
  const slides: PptxGenJS.Slide[] = [];
  function page() {
    if (slides.length >= 100) throw new Error('This report exceeds 100 slides. Reduce the number of categories or shorten the saved discussion.');
    const slide = pptx.addSlide();
    slides.push(slide);
    return slide;
  }
  function rect(s: PptxGenJS.Slide, name: string, x: number, y: number, w: number, h: number, color: string) {
    if (w > 0) s.addShape(pptx.ShapeType.rect, { objectName: name, x, y, w, h,
      fill: { color }, line: { transparency: 100 } });
  }

  const cover = page();
  cover.background = { color: navy };
  rect(cover, 'Spine', 0, 0, 0.16, H, sea);
  rect(cover, 'Logo backing', W - margin - 0.84, 0.49, 0.84, 0.84, white);
  cover.addImage({ data: logo.dataUrl, x: W - margin - 0.77, y: 0.56, w: 0.7, h: 0.7, altText: 'UHPAB Study' });
  text(cover, 'Report type', [simulated ? 'RESEARCH REPORT DEFENCE  /  SIMULATED DATA ONLY' : 'RESEARCH REPORT DEFENCE'], margin, 0.77, 9, 16, sea, true);
  const titleSize = [40, 36, 32, 28, 24, 20].find(size => {
    try { return lines(topic, width, size, true).length * leading(size) <= 4.25; } catch { return false; }
  });
  if (!titleSize) throw new Error('The exact report title cannot fit on the cover. Review its length and word breaks.');
  const heading = lines(topic, width, titleSize, true);
  text(cover, 'Study title', heading, margin, 3.74 - heading.length * leading(titleSize) / 2, width, titleSize, white, true);
  rect(cover, 'Cover rule', margin, 6.24, width, 0.015, '447082');
  text(cover, 'Brand', ['UHPAB Study'], margin, 6.56, 4, 16, white, true);
  text(cover, 'Scope', [objectives.size + ' assessed objective' + (objectives.size === 1 ? '' : 's') + '   /   ' +
    findings.length + ' measure' + (findings.length === 1 ? '' : 's')], W - margin - 7, 6.56, 7, 16, sea, false, 'right');

  function section(kicker: string, heading: string) {
    const s = page();
    s.background = { color: white };
    rect(s, 'Section mark', margin, 0.51, 0.38, 0.06, teal);
    text(s, 'Section', [kicker], margin + 0.53, 0.385, width - 0.53, 13, teal, true);
    text(s, 'Heading', [heading], margin, 0.89, width, 30, navy, true);
    return s;
  }

  function narrative(kicker: string, heading: string, blocks: string[], size = 22) {
    let s: PptxGenJS.Slide | undefined;
    let y = 0;
    for (const block of blocks) {
      const content = lines(block, width - 0.42, size);
      for (let offset = 0; offset < content.length;) {
        if (!s || y + leading(size) * Math.min(2, content.length - offset) + 0.06 > 6.55) {
          s = section(kicker + (s ? '   /   CONTINUED' : ''), heading);
          y = 1.91;
        }
        const count = Math.floor((6.55 - y - 0.06) / leading(size));
        const part = content.slice(offset, offset + count);
        rect(s, 'Paragraph guide', margin, y + 0.06, 0.055, part.length * leading(size) - 0.02, '73BDB1');
        y = text(s, 'Report text', part, margin + 0.36, y, width - 0.42, size) + 0.29;
        offset += part.length;
      }
    }
  }

  narrative('STUDY FOCUS', 'Specific objectives', [...objectives].map(([n, objective]) => pad(n) + '. ' + objective));

  findings.forEach((f, index) => {
    const kicker = 'OBJECTIVE ' + pad(f.number) + '   /   MEASURE ' + pad(index + 1);
    const measure = clean(f.measure), summary = clean(f.summary);
    const question = lines(measure, width, 23, true);
    const interpretation = lines(summary, width - 0.56, 19);
    const boxHeight = interpretation.length * leading(19) + 0.32;
    const tall = question.length > 3 || interpretation.length > 4 ||
      1.9 + question.length * leading(23) + 1.45 + boxHeight >= 6.55;
    if (tall || !f.rows.length) narrative(kicker, 'Findings', [measure, summary]);
    if (!f.rows.length) return;
    let i = 0;
    while (i < f.rows.length) {
      const s = section(kicker + (i ? '   /   CONTINUED' : ''), 'Response distribution');
      s.addNotes([measure, summary].join('\n'));
      let y = 1.69;
      if (!tall) y = text(s, 'Measure', question, margin, y, width, 23, navy, true) + 0.15;
      const showSummary = !tall && !i;
      const bottom = showSummary ? 6.56 - boxHeight - 0.18 : 6.55;
      if (showSummary) {
        rect(s, 'Interpretation panel', margin, 6.56 - boxHeight, width, boxHeight, 'EAF6F3');
        text(s, 'Interpretation', interpretation, margin + 0.28, 6.67 - boxHeight, width - 0.56, 19);
      }
      text(s, 'Denominator', ['Valid: ' + f.valid + ' of ' + f.total + '     Missing: ' + f.missing], margin, y, 7, 15, muted, true);
      text(s, 'Count column', ['Count'], 9.56, y, 1.17, 15, muted, true, 'right');
      text(s, 'Share column', ['% of valid'], W - margin - 1.7, y, 1.7, 15, muted, true, 'right');
      y += 0.43;
      rect(s, 'Column rule', margin, y, width, 0.015, 'C9DDDF');
      y += 0.1;
      const start = i;
      while (i < f.rows.length) {
        const row = f.rows[i];
        const label = lines(clean(row.label), 4.6, 18);
        const h = Math.max(0.61, label.length * leading(18) + 0.21);
        if (y + h > bottom) break;
        text(s, 'Category', label, margin, y + 0.07, 4.6, 18);
        const mid = y + h / 2;
        rect(s, 'Full scale', 5.62, mid - 0.1, 3.85, 0.2, 'E1EEEF');
        rect(s, 'Percentage', 5.62, mid - 0.1, 3.85 * row.percentage / 100, 0.2, teal);
        text(s, 'Frequency', [String(row.frequency)], 9.56, mid - 0.18, 1.17, 18, navy, false, 'right');
        text(s, 'Share', [row.percentage + '%'], W - margin - 1.7, mid - 0.18, 1.7, 18, teal, true, 'right');
        y += h;
        i++;
      }
      if (i === start) throw new Error('A category label is too long to fit. Shorten it in the analysis before exporting.');
    }
  });

  const five = chapters.chapter5;
  const sections = [
    ['Discussion of findings', 'discussionOfFindings', 'discussion'],
    ['Conclusions', 'conclusions'],
    ['Recommendations', 'recommendations'],
    ['Implications for nursing practice', 'implicationsToNursingPractice', 'implications'],
  ];
  for (const [heading, ...keys] of sections) {
    const blocks = keys.map(key => paragraphs(five?.[key])).find(items => items.length);
    if (blocks) narrative('CHAPTER FIVE', heading, blocks, 20);
  }
  slides.slice(1).forEach((s, i) => {
    rect(s, 'Footer rule', margin, 6.77, width, 0.014, 'CCDCDF');
    text(s, 'Footer', ['UHPAB Study    /    Research report defence' + (simulated ? '    /    SIMULATED DATA ONLY' : '')], margin, 6.94, 9, 12, muted);
    text(s, 'Page', [pad(i + 2) + ' / ' + pad(slides.length)], W - margin - 2, 6.94, 2, 12, teal, true, 'right');
  });
  const blob = await pptx.write({ outputType: 'blob', compression: true });
  if (!(blob instanceof Blob)) throw new Error('PowerPoint export failed. Please try again.');
  return blob.type === mime ? blob : new Blob([blob], { type: mime });
}
