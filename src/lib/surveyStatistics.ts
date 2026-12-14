import jStat from 'jstat';
import { answerIndex, clean, type Dataset, type Question } from './studyData';

export type Mode='Multiple responses'|'Cross-tabulation'|'Knowledge'|'Attitude'|'Practice';
export type Output={
  title:string; summary:string; notes:string[]; headers:string[]; cells:(string|number)[][];
  bars:{label:string;percent:number}[];
};
const pct=(n:number,d:number)=>Number((100*n/d).toFixed(1));
const sum=(a:number[])=>a.reduce((s,x)=>s+x,0);

export function association(matrix:number[][]){
  const rows=matrix.map(sum);
  const cols=matrix[0].map((_,i)=>sum(matrix.map(row=>row[i])));
  const n=sum(rows);
  if(!n||rows.length<2||cols.length<2||[...rows,...cols].includes(0))
    return 'No test: each variable needs at least two observed categories and no empty margins.';
  let statistic=0, sparse=false;
  matrix.forEach((row,i)=>row.forEach((v,j)=>{
    const expected=rows[i]*cols[j]/n;
    if(expected<5)sparse=true;
    statistic+=(v-expected)**2/expected;
  }));
  const pText=(p:number)=>p<0.001?'p < 0.001':'p = '+p.toFixed(3);
  if(!sparse){
    const df=(rows.length-1)*(cols.length-1);
    return 'Pearson chi-square ('+df+' df) = '+statistic.toFixed(3)+', '+pText(1-jStat.chisquare.cdf(statistic,df))+'.';
  }
  if(rows.length!==2||cols.length!==2)return 'No test: expected counts below five in a larger table. Seek an exact or simulation-based analysis.';
  // Conditional on fixed margins: sum probabilities no larger than that observed.
  const logProbability=(x:number)=>jStat.combinationln(rows[0],x)+jStat.combinationln(rows[1],cols[0]-x)-jStat.combinationln(n,cols[0]);
  const observed=logProbability(matrix[0][0]);
  let p=0;
  for(let x=Math.max(0,cols[0]-rows[1]);x<=Math.min(rows[0],cols[0]);x++){
    const probability=logProbability(x);
    if(probability<=observed+1e-7)p+=Math.exp(probability);
  }
  return 'Fisher exact test (two-sided), '+pText(Math.min(1,p))+'.';
}

// Called only for the batch that passed header, gate and answer validation.
export function analyse(mode:Mode,items:Question[],data:Dataset,missing:string,independent=false):Output {
  if(items.length<2||new Set(items.map(q=>q.code)).size!==items.length)throw Error('Choose at least two different questions.');
  const indexes=items.map(q=>data.headers.map(clean).indexOf(clean(q.code)));
  if(indexes.includes(-1)||items.some(q=>!q.options.length))throw Error('Use linked single-choice columns.');
  if(mode==='Multiple responses' && items.some(q=>q.options.length!==2 || q.options.map(clean).join('/')!=='yes/no'||q.objective!==items[0].objective))
    throw Error('Choose Yes/No items under the same objective. Yes must be code 1.');
  if(mode!=='Multiple responses' && mode!=='Cross-tabulation' && items.some(q=>q.score?.domain!==mode))
    throw Error('Choose items from one scoring domain.');
  const answers:number[][]=[];
  for(const row of data.rows){
    const values=indexes.map((col,i)=>{
      const s=row[col];
      if(!s||clean(s)===clean(missing))return -1;
      const value=answerIndex(items[i].options,s);
      if(value<0)throw Error('Check the coding of '+items[i].code+'.');
      return value;
    });
    if(!values.includes(-1))answers.push(values);
  }
  const n=answers.length;
  if(!n)throw Error('No complete responses across the selected items.');
  const basis=n+' of '+data.rows.length+' records complete; '+(data.rows.length-n)+' excluded (missing or skipped).';
  const notes=items.map(q=>q.code+': '+q.prompt);
  const codes=items.map(q=>q.code).join(', ');
  if(mode==='Cross-tabulation'){
    if(items.length!==2||items.some(q=>q.options.length>12))throw Error('Choose two questions with up to 12 categories each.');
    const [x,y]=items;
    const matrix=x.options.map(()=>y.options.map(()=>0));
    answers.forEach(([i,j])=>matrix[i][j]++);
    const test=independent?association(matrix):'Descriptive counts only.';
    const comparison=matrix.flatMap((row,i)=>sum(row)?[x.options[i]+': '+row[0]+' of '+sum(row)+' ('+pct(row[0],sum(row))+'%)']:[]).join('; ');
    const totals=y.options.map((_,j)=>sum(matrix.map(row=>row[j])));
    const cells:(string|number)[][]=matrix.map((row,i)=>[x.options[i],...row.map(v=>sum(row)?v+' ('+pct(v,sum(row))+'%)':'0'),sum(row)]);
    cells.push(['Total',...totals,n]);
    return {title:x.code+' by '+y.code,headers:[x.code+' / '+y.code,...y.options,'Total'],cells,
      summary:'Cross-tabulation of '+x.code+' ('+x.prompt+') and '+y.code+' ('+y.prompt+'). '+basis+' For '+y.code+' = '+y.options[0]+', by '+x.code+': '+comparison+'. '+test+' This comparison does not establish causation.',
      notes:[...notes,'Cells show count and row percentage. Totals are counts.'],
      bars:matrix.flatMap((row,i)=>sum(row)?[{label:x.options[i]+' / '+y.options[0],percent:pct(row[0],sum(row))}]:[])};
  }
  if(mode==='Multiple responses'){
    const exclusive=items.map(q=>/(?:^|\s\/\s)(?:none(?: of (?:these|the above))?|not applicable|n\/a)[.!]?$/i.test(q.prompt));
    if(answers.some(row=>row.some((v,i)=>exclusive[i]&&v===0)&&row.filter(v=>v===0).length>1))
      throw Error('An exclusive response such as None appears with another selection. Correct the source file.');
    const counts=items.map((_,i)=>answers.filter(row=>row[i]===0).length);
    const bars=items.map((q,i)=>({label:q.code,percent:pct(counts[i],n)}));
    const details=items.map((q,i)=>q.prompt+' '+counts[i]+' of '+n+' ('+bars[i].percent+'%).');
    return {title:mode,notes,bars,headers:['Item','Selected','% of respondents'],
      cells:bars.map((b,i)=>[b.label,counts[i],b.percent]),
      summary:'Multiple responses: '+basis+' '+details.join(' ')+' Percentages can total more than 100%.'};
  }
  const points=items.map(q=>q.score!.points);
  const min=sum(points.map(a=>Math.min(...a))),max=sum(points.map(a=>Math.max(...a)));
  if(max<=min)throw Error('Check the scoring range.');
  const totals=answers.map(row=>sum(row.map((v,i)=>points[i][v]))).sort((a,b)=>a-b);
  const mean=sum(totals)/n,median=(totals[Math.floor(n/2)]+totals[Math.floor((n-1)/2)])/2;
  const distribution=new Map<number,number>();
  totals.forEach(v=>distribution.set(v,(distribution.get(v)||0)+1));
  const bars=[...distribution].map(([v,count])=>({label:String(v),percent:pct(count,n)}));
  return {title:mode+' score',notes:notes.map((s,i)=>s+' Points in answer order: '+points[i].join(', ')),
    bars,headers:['Score','Frequency','% of complete records'],cells:bars.map(b=>[Number(b.label),distribution.get(Number(b.label))!,b.percent]),
    summary:mode+' ('+codes+'): '+basis+' Possible score '+min+' to '+max+'; mean '+Number(mean.toFixed(2))+', median '+median+', observed range '+totals[0]+' to '+totals[n-1]+'.'};
}
