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
    .filter(s=>/\b(?:will|shall|plans? to|is expected to|is going to|proposes? to)\b/i.test(s));
}

export function chartPng(rows:ReturnType<typeof resultData>,pie:boolean) {
  if(!rows.length||rows.length>10||rows.some(r=>r.label.length>38)) throw Error('Use a table for more than 10 categories or labels longer than 38 characters.');
  const canvas=document.createElement('canvas');
  canvas.width=1800;canvas.height=1080;
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error('Chart rendering is unavailable. Please retry in another browser.');
  ctx.scale(2,2);ctx.fillStyle='#fff';ctx.fillRect(0,0,900,540);
  ctx.font='22px "Times New Roman", serif';ctx.textBaseline='middle';
  const colors=['#135493','#078071','#bc5a19','#854698','#9e3249','#407c28','#76542e','#475367','#00788e','#b38b05'];
  const total=rows.reduce((n,r)=>n+r.frequency,0);
  const max=Math.max(...rows.map(r=>r.frequency));
  let angle=-Math.PI/2;
  rows.forEach((r,i)=>{
    const y=270+(i-(rows.length-1)/2)*50;
    ctx.fillStyle=colors[i];
    if(pie){
      const end=angle+2*Math.PI*r.frequency/total;
      ctx.beginPath();ctx.moveTo(175,270);ctx.arc(175,270,165,angle,end);ctx.closePath();ctx.fill();
      angle=end;ctx.fillRect(355,y-10,20,20);
    }else ctx.fillRect(355,y-14,345*r.frequency/max,28);
    ctx.fillStyle='#111';ctx.textAlign='left';ctx.fillText(r.label,pie?387:8,y,335);
    ctx.textAlign='right';ctx.fillText(r.frequency+' ('+r.percentage+'%)',892,y,155);
  });
  return Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]),c=>c.charCodeAt(0));
}
