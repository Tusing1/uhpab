export function annualComparison(text: string) {
  const lines = text.trim().split(/\r?\n/).map(line => line.split(/[,\t]/).map(cell=>cell.trim()));
  const [header,...data]=lines;
  if (header.length!==3 || !/^year$/i.test(header[0]) || header.slice(1).some(x=>!x || x.length>32) || header[1].toLowerCase()===header[2].toLowerCase())
    throw Error('Start with Year and two distinct measure names, separated by commas or tabs.');
  if(data.length<2 || data.length>30) throw Error('Include 2 to 30 annual rows.');
  let last=0;
  const rows=data.map(([year,a,b,...rest],i)=>{
    if(rest.length || !/^\d{4}$/.test(year) || +year<=last || [a,b].some(v=>!/^\d{1,3}(?:\.\d{1,3})?%?$/.test(v) || parseFloat(v)>100))
      throw Error('Check row '+(i+2)+': years must increase and both percentages must be between 0 and 100.');
    last=+year;
    return {year, a:parseFloat(a), b:parseFloat(b),gap:Number((parseFloat(a)-parseFloat(b)).toFixed(3))};
  });
  return {names:header.slice(1),rows};
}

export function annualSummary(text:string) {
  const {names,rows}=annualComparison(text);
  const first=rows[0], last=rows[rows.length-1];
  const measures=(['a','b'] as const).map((key,i)=>{
    const values=rows.map(row=>row[key]);
    return names[i]+': '+first[key]+'% in '+first.year+' and '+last[key]+'% in '+last.year+
      '. The annual estimates ranged from '+Math.min(...values)+'% to '+Math.max(...values)+'%.';
  });
  const gaps=rows.map(row=>row.gap);
  return [
    'The comparison covered '+rows.length+' paired annual records from '+first.year+' to '+last.year+'.'+
      (+last.year- +first.year+1===rows.length?'':' Years without paired estimates were not interpolated.'),
    ...measures,
    'The signed difference ('+names[0]+' minus '+names[1]+') ranged from '+Math.min(...gaps)+' to '+Math.max(...gaps)+' percentage points. It was '+first.gap+' in '+first.year+' and '+last.gap+' in '+last.year+'.',
  ];
}

export function annualChart(text:string){
  const {names,rows}=annualComparison(text);
  const c=document.createElement('canvas');
  c.width=1080;c.height=640;
  const ctx=c.getContext('2d')!;
  ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);
  ctx.font='24px "Times New Roman", serif';
  const x=(year:string)=>90+920*(+year-Number(rows[0].year))/(Number(rows[rows.length-1].year)-Number(rows[0].year));
  const y=(v:number)=>550-v*4.6;
  ctx.textAlign='right';
  for(let n=0;n<=100;n+=20){
    ctx.fillStyle='#111';ctx.fillText(n+'%',78,y(n)+8);
    ctx.fillStyle='#ccc';ctx.fillRect(90,y(n),920,1);
  }
  ctx.fillStyle='#111';ctx.textAlign='center';
  let last=-100;
  rows.forEach(({year},i)=>{
    if(i===rows.length-1 || x(year)-last>82 && x(year)<928){ctx.fillText(year,x(year),596);last=x(year)}
  });
  (['a','b'] as const).forEach((key,i)=>{
    ctx.strokeStyle=ctx.fillStyle=i?'#555':'#000';ctx.lineWidth=4;
    ctx.setLineDash(i?[14,9]:[]);
    ctx.beginPath();ctx.moveTo(85+i*500,40);ctx.lineTo(155+i*500,40);ctx.stroke();
    ctx.textAlign='left';ctx.fillText(names[i],170+i*500,49,370);
    ctx.beginPath();
    rows.forEach((r,j)=>{
      if(!j || +r.year!==+rows[j-1].year+1)ctx.moveTo(x(r.year),y(r[key]));
      else ctx.lineTo(x(r.year),y(r[key]));
    });ctx.stroke();
    rows.forEach(r=>ctx.fillRect(x(r.year)-5,y(r[key])-5,10,10));
  });
  return Uint8Array.from(atob(c.toDataURL('image/png').split(',')[1]),v=>v.charCodeAt(0));
}
