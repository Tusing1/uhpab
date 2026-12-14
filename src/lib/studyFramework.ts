export type StudyFramework = {
  enabled: boolean; factors: string; context: string; outcome: string; explanation: string;
};
export function readFramework(value: unknown): StudyFramework {
  const stored = value && typeof value === 'object' ? value as Record<string,unknown> : {};
  const field = (key: string) => typeof stored[key] === 'string' ? stored[key] as string : '';
  return { enabled: stored.enabled === true, factors: field('factors'), context: field('context'),
    outcome: field('outcome'), explanation: field('explanation') };
}

export function frameworkIssue(data: StudyFramework) {
  if (!data.factors.trim() || !data.outcome.trim() || !data.explanation.trim())
    return 'Add factors, an outcome and a short explanation, or turn off the figure.';
  const factors = data.factors.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if (factors.length > 6 || factors.some(f=>f.length > 55)) return 'Use up to six factors of 55 characters each.';
  if (data.context.length > 105 || data.outcome.length > 75) return 'Shorten the context or outcome label.';
  if (new Set(factors.map(f=>f.toLowerCase())).size !== factors.length) return 'Remove repeated factors.';
  return '';
}

// The preview and print image share the same measured labels. The connector
// denotes a proposed relationship, not a demonstrated causal direction.
export function frameworkImage(data: StudyFramework) {
  const issue = frameworkIssue(data);
  if (issue) throw Error(issue);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('This browser could not draw the conceptual framework.');
  const font = '16px "Times New Roman", serif';
  ctx.font = font;
  const wrap = (label: string, width: number) => {
    const lines = [''];
    for (const word of label.trim().split(/\s+/)) {
      if (ctx.measureText(word).width > width) throw Error('Use shorter words in the framework labels.');
      const line = (lines[lines.length-1]+' '+word).trim();
      if (ctx.measureText(line).width <= width) lines[lines.length-1] = line;
      else lines.push(word);
    }
    return lines;
  };
  const items = data.factors.split(/\r?\n/).filter(x=>x.trim()).map(x=>wrap(x,226));
  const outcome = wrap(data.outcome,178);
  const context = data.context.trim() ? wrap(data.context,490) : [];
  const h = Math.max(134, items.flat().length*21 + items.length*7 + 54, outcome.length*21+60);
  const height = h + (context.length ? 70+context.length*21 : 0) + 4;
  canvas.width=1620; canvas.height=height*3;
  ctx.scale(3,3);
  ctx.fillStyle='white'; ctx.fillRect(0,0,540,height);
  ctx.textBaseline='middle';
  function box(x:number,y:number,w:number,height:number,label:string) {
    ctx.fillStyle='#eeeeee'; ctx.fillRect(x,y,w,34);
    ctx.strokeStyle='black'; ctx.lineWidth=1.25; ctx.strokeRect(x,y,w,height);
    ctx.fillStyle='black'; ctx.font='bold '+font;
    ctx.fillText(label,x+13,y+18);
    ctx.font=font;
  }
  box(2,2,270,h,'Study factors');
  let y=55;
  for (const item of items) {
    ctx.fillRect(16,y-2,4,4);
    for (const line of item) {ctx.fillText(line,30,y);y+=21;}
    y+=7;
  }
  box(334,2,204,h,'Outcome');
  outcome.forEach((line,i)=>ctx.fillText(line,347,55+i*21));
  ctx.fillRect(272,2+h/2,62,1.5);
  if(context.length) {
    ctx.fillRect(302,2+h/2,1.5,h/2+20);
    box(2,h+22,536,50+context.length*21,'Context');
    context.forEach((line,i)=>ctx.fillText(line,15,h+75+i*21));
  }
  return {url:canvas.toDataURL('image/png'),width:540,height};
}
