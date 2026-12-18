type Entry = {label:string;frequency:string|number};
export function resultData(input:Entry[]) {
  const rows=input.map(r=>({label:r.label.trim(),frequency:String(r.frequency).trim()}));
  if(rows.length<2 || rows.some(r=>!r.label || !/^\d+$/.test(r.frequency))) return [];
  if(rows.some(r=>/^(?:grand\s+)?totals?:?$/i.test(r.label)))return [];
  if(new Set(rows.map(r=>r.label.toLowerCase())).size!==rows.length) return [];
  const total=rows.reduce((n,r)=>n+Number(r.frequency),0);
  if(!Number.isSafeInteger(total)||!total)return [];
  return rows.map(r=>({label:r.label,frequency:Number(r.frequency),percentage:Number((Number(r.frequency)/total*100).toFixed(1))}));
}

export function parseCounts(text:string){
  const rows=text.trim().split(/\r?\n/).map(line=>line.split(/\t|,|;/).map(v=>v.trim()));
  if(rows.some(c=>c.length!==2))return [];
  const values=rows.map(([label,frequency])=>({label,frequency}));
  return resultData(values).length?values:[];
}

export function plannedPhrases(text:string) {
  return text.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').split(/(?<=[.!?])\s+/)
    .filter(s=>!/\b(?:future research|future stud\w+|further research|future survey)\b/i.test(s)&&/\b(?:will|shall|plans? to|is expected to|is going to|proposes? to)\b/i.test(s));
}

const width = 900, height = 540, margin = 16;
const ink = '#161616';
const font = (size: number, bold = false) => (bold ? 'bold ' : '') + size + 'px "Times New Roman", serif';
type Rows = ReturnType<typeof resultData>;

function fitLabel(ctx: CanvasRenderingContext2D, label: string, available: number, rowHeight: number) {
  ctx.font = font(24);
  if (ctx.measureText(label).width <= available) return { lines: [label], size: 24 };

  // Prefer a word boundary. Split a long unbroken category only when necessary.
  const chars = Array.from(label);
  for (const wordsOnly of [true, false]) {
    for (let size = Math.min(23, Math.floor((rowHeight - 6) / 2)); size >= 15; size--) {
      ctx.font = font(size);
      if (ctx.measureText(label).width <= available) return { lines: [label], size };
      let best: string[] | undefined;
      let widest = available;
      for (let i = 1; i < chars.length; i++) {
        if (wordsOnly && !/\s/.test(chars[i])) continue;
        const lines = [chars.slice(0, i).join('').trimEnd(), chars.slice(i).join('').trimStart()];
        const measure = Math.max(...lines.map(line => ctx.measureText(line).width));
        if (measure <= widest) {
          widest = measure;
          best = lines;
        }
      }
      if (best) return { lines: best, size };
    }
  }
  throw Error('Use a table for category labels that cannot fit legibly.');
}

const shades = ['#222222', '#888888', '#454545', '#767676', '#303030',
  '#828282', '#505050', '#707070', '#393939', '#7b7b7b'];

function marker(ctx: CanvasRenderingContext2D, x: number, y: number, index: number) {
  ctx.beginPath();
  ctx.arc(x, y, 13, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.font = font(19, true);
  ctx.fillText(String(index + 1), x, y);
}

function drawPie(ctx: CanvasRenderingContext2D, rows: Rows, total: number, area: number) {
  const cx = area / 2, cy = 290, radius = cx - 50;
  const start = -Math.PI / 2, turn = 2 * Math.PI;
  let sum = 0;
  const slices = rows.flatMap(({ frequency }, index) => {
    if (!frequency) return [];
    const from = start + turn * (sum / total);
    sum += frequency;
    const to = start + turn * (sum / total);
    const mid = (from + to) / 2;
    return [{ index, from, to, dx: Math.cos(mid), dy: Math.sin(mid) }];
  });
  for (const { index, from, to } of slices) {
    ctx.fillStyle = shades[index];
    ctx.beginPath();
    if (slices.length > 1) ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, from, to);
    ctx.closePath();
    ctx.fill();
  }
  if (slices.length > 1) {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.6;
    for (const { from } of slices) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + radius * Math.cos(from), cy + radius * Math.sin(from));
      ctx.stroke();
    }
  }

  // Small sectors get external keys, ordered by height on each side to avoid collisions.
  for (const side of [-1, 1]) {
    const outside = slices.filter(s => Math.sign(s.dx) === side && (s.to - s.from) * radius * 0.66 < 36)
      .sort((a, b) => a.dy - b.dy);
    const positions = outside.map(s => cy + (radius + 7) * s.dy);
    for (let i = positions.length - 2; i >= 0; i--)
      positions[i] = Math.min(positions[i], positions[i + 1] - 34);
    let previous = 45;
    outside.forEach(({ dx, dy, index }, i) => {
      const y = cy + (radius + 7) * dy;
      const keyY = Math.max(previous + 34, positions[i]);
      previous = keyY;
      const keyX = cx + side * (radius + 30);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + radius * dx, cy + radius * dy);
      ctx.lineTo(cx + (radius + 7) * dx, y);
      ctx.lineTo(cx + (radius + 7) * side, y);
      ctx.lineTo(keyX - side * 14, keyY);
      ctx.stroke();
      marker(ctx, keyX, keyY, index);
    });
  }
  for (const { dx, dy, index, to, from } of slices) {
    if ((to - from) * radius * 0.66 < 36) continue;
    const offset = slices.length === 1 ? 0 : radius * 0.66;
    marker(ctx, cx + dx * offset, cy + dy * offset, index);
  }
}

export function chartPng(rows: Rows, pie: boolean) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 10 || rows.some(r => typeof r?.label !== 'string' || r.label.length > 38))
    throw Error('Use a table for more than 10 categories or labels longer than 38 characters.');
  rows = resultData(rows);
  if (!rows.length) throw Error('Check category labels and frequencies before rendering the chart.');
  const canvas = document.createElement('canvas');
  canvas.width = width * 2;
  canvas.height = height * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Chart rendering is unavailable. Please retry in another browser.');
  ctx.scale(2, 2);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.textBaseline = 'middle';

  const total = rows.reduce((n, r) => n + r.frequency, 0);
  const max = Math.max(...rows.map(r => r.frequency));
  const values = rows.map(r => {
    // Rounding should not turn a nonzero category into an apparent absence.
    const share = r.percentage === 0 && r.frequency > 0 ? '<0.1' :
      r.percentage === 100 && r.frequency < total ? '>99.9' : r.percentage;
    return r.frequency + ' (' + share + '%)';
  });
  let valueSize = 24;
  ctx.font = font(valueSize);
  while (valueSize > 17 && values.some(v => ctx.measureText(v).width > 230)) ctx.font = font(--valueSize);
  const valueWidth = Math.max(150, ...values.map(v => ctx.measureText(v).width));
  const plotEnd = width - margin - valueWidth - 16;
  const pieWidth = Math.min(360, plotEnd - 320);
  const labelX = pie ? pieWidth + 40 : margin;
  ctx.font = font(24);
  const labelWidth = pie ? plotEnd - labelX :
    Math.min(390, Math.max(140, ...rows.map(r => ctx.measureText(r.label).width)));
  const barStart = labelX + labelWidth + 18;
  const step = Math.min(90, 464 / rows.length);
  const top = 290 - step * rows.length / 2;

  ctx.fillStyle = ink;
  ctx.font = font(22, true);
  ctx.textAlign = 'left';
  ctx.fillText('Category', labelX, 28);
  ctx.textAlign = 'center';
  ctx.fillText('N = ' + total, pie ? pieWidth / 2 : (barStart + plotEnd) / 2, 28);
  ctx.textAlign = 'right';
  ctx.fillText('Frequency (%)', width - margin, 28);
  ctx.fillRect(margin, 49, width - 2 * margin, 2);
  ctx.fillRect(margin, 527, width - 2 * margin, 2);

  if (pie) drawPie(ctx, rows, total, pieWidth);
  else {
    ctx.fillStyle = ink;
    ctx.fillRect(barStart - 1, top, 1, step * rows.length);
  }
  rows.forEach((row, index) => {
    const y = top + (index + 0.5) * step;
    if (pie) {
      marker(ctx, pieWidth + 15, y, index);
    } else if (row.frequency) {
      ctx.fillStyle = '#404040';
      const thickness = Math.min(40, step * 0.58);
      ctx.fillRect(barStart, y - thickness / 2, (plotEnd - barStart) * (row.frequency / max), thickness);
    }
    const { lines, size } = fitLabel(ctx, row.label, labelWidth, step);
    ctx.fillStyle = ink;
    ctx.font = font(size);
    ctx.textAlign = 'left';
    lines.forEach((line, i) => ctx.fillText(line, labelX, y + (i - (lines.length - 1) / 2) * (size + 1)));
    ctx.font = font(valueSize);
    ctx.textAlign = 'right';
    ctx.fillText(values[index], width - margin, y);
  });
  return Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]), c => c.charCodeAt(0));
}
