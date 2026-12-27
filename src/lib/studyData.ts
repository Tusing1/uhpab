import { resultData } from './resultPresentation';
import { objectiveKey } from './literatureNotes';

export type Question={
  paper?:{codes:string[];excluded:[string,string][]};
  code:string;objective:string;prompt:string;options:string[];
  askIf?:{code:string;answer:string;signature:string};
  score?:{domain:'Knowledge'|'Attitude'|'Practice';points:number[]};
};
export const gateSignature=(q:Question)=>JSON.stringify([q.prompt,q.options,q.objective]);
export function answerIndex(options:string[],value:string){
  const label=options.findIndex(o=>clean(o)===clean(value));
  const index=/^[1-9]\d*$/.test(value)?Number(value)-1:label;
  return options[index] && (label<0||label===index)?index:-1;
}
export type Dataset={headers:string[];rows:string[][];trimmed:number};
export const clean=(v:string)=>v.trim().toLowerCase();
export function questionIndex(q:Question,objectives:string[]){
  const keys=objectives.map(objectiveKey);
  const key=objectiveKey(q.objective);
  return keys.indexOf(key)===keys.lastIndexOf(key)?keys.indexOf(key):-1;
}
export function validateQuestion(q:Question,others:Question[],objectives:string[]){
  if(q.paper){
    const {codes,excluded}=q.paper;
    if(q.askIf||q.score||!Array.isArray(codes)||!Array.isArray(excluded)||codes.length!==q.options.length||codes.length<2||
      excluded.some(e=>!Array.isArray(e)||e.length!==2||typeof e[1]!=='string'||!/^[\p{L}][\p{L}\p{N} ,.'()/-]{0,99}$/u.test(e[1])))
      return 'Review the paper answer key.';
    const all=[...codes,...excluded.map(e=>e[0])];
    if(all.length>30||all.some(c=>typeof c!=='string'||!/^[A-Z][A-Z0-9]{0,7}$/.test(c))||new Set(all).size!==all.length)
      return 'Use distinct paper answer codes.';
  }
  if(q.askIf){
    const parent=others.find(p=>p.code===q.askIf!.code);
    if(!parent||parent.askIf||parent.code===q.code||!parent.options.includes(q.askIf.answer)||gateSignature(parent)!==q.askIf.signature)
      return 'Review the skip rule. Select a current, unconditional single-choice question and answer.';
  }
  if(q.score && (!['Knowledge','Attitude','Practice'].includes(q.score.domain)||!q.options.length||
    !Array.isArray(q.score.points)||q.score.points.length!==q.options.length||
    !q.score.points.every(n=>Number.isInteger(n)&&n>=0&&n<=100)||new Set(q.score.points).size<2))
    return 'Enter a score from 0 to 100 for each answer, with at least two different scores.';
  if(questionIndex(q,objectives)<0) return 'Choose a distinct current objective.';
  if(/^(name|email|phone|address|nin|dob|patient_id|full_name)$/i.test(q.code))return 'Use a non-identifying question code.';
  if(!/^[A-Za-z][A-Za-z0-9_]{0,29}$/.test(q.code)||clean(q.code)==='record_id'||others.some(x=>clean(x.code)===clean(q.code))) return 'Choose a unique short code starting with a letter. Use letters, digits and underscores.';
  if(!q.prompt.trim()||/[<>]/.test(q.prompt))return 'Enter a clear question without markup.';
  if(q.options.some((v,i)=>/^[1-9]\d*$/.test(v)&&Number(v)!==i+1))return 'Use descriptive labels rather than conflicting numeric codes.';
  if(q.options.length && (q.options.length<2 || q.options.some(o=>!o.trim()||/[<>]/.test(o)||/^totals?$/i.test(o)) || new Set(q.options.map(clean)).size!==q.options.length))return 'Enter at least two different answer labels, one per line.';
  return '';
}
export const optionText=(q:Question)=>q.paper&&validateQuestion(q,[],[q.objective])?'Review the paper answer key.':q.paper?[...q.options.map((o,i)=>q.paper!.codes[i]+' = '+o),...q.paper.excluded.map(([code,label])=>code+' = '+label+' (excluded)')].join(' · '):(q.askIf?'Only if '+q.askIf.code+' = '+q.askIf.answer+'; otherwise leave blank. ':'')+
  (q.options.length?q.options.map((o,i)=>(i+1)+' = '+o).join(' · '):'Numeric response');
export function csv(rows:(string|number)[][]) {
  return rows.map(row=>row.map(value=>{
    const s=String(value);
    return '"'+(/^\s*[=+@\-\t\r]/.test(s) && !/^-?\d+(?:\.\d+)?$/.test(s)?"'":'')+s.replace(/"/g,'""')+'"';
  }).join(',')).join('\r\n');
}
export function dataset(grid:string[][]):Dataset {
  if(grid.length>5001 || grid.some(r=>r.length>80))throw Error('Use up to 5,000 responses and 80 columns.');
  const headers=grid[0]?.map(s=>s.trim()) || [];
  if(!headers.length || headers.some(s=>!s||s.length>100)||new Set(headers.map(clean)).size!==headers.length)throw Error('Use a unique, non-empty header for each column.');
  if(headers.some(h=>/^(?:(?:first|last|full|patient|participant|respondent|sur|given)?name|phone(?:number)?|mobile|email(?:address)?|address|nin|nationalid|patientid|dob|dateofbirth)$/i.test(h.replace(/[\W_]/g,''))))throw Error('Remove identifying columns before importing. Use anonymous record codes only.');
  let trimmed=0;
  const ids=new Set<string>(),id=headers.map(clean).indexOf('record_id');
  const rows:string[][]=[];
  grid.slice(1).forEach((row,i)=>{
    if(row.length===1 && !row[0].trim() && headers.length>1)throw Error('Remove blank record at row '+(i+2)+'.');
    if(row.length!==headers.length)throw Error('Check the number of cells in row '+(i+2)+'.');
    const cells=row.map(v=>{
      if(v.length>500 || /^\s*=/.test(v))throw Error('Use short, plain values without formulas in row '+(i+2)+'.');
      if(v!==v.trim())trimmed++;
      return v.trim();
    });
    if(id>=0){
      const key=clean(cells[id]);
      if(!key||ids.has(key))throw Error('Missing or repeated record_id in row '+(i+2)+'. Confirm each response in the original file.');
      ids.add(key);
    }
    rows.push(cells);
  });
  if(!rows.length)throw Error('Add at least one response below the headers.');
  return {headers,rows,trimmed};
}
export function delimitedRows(text:string) {
  if(text.length>2000000)throw Error('Use a file below 2 MB.');
  text=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  const first=text.split('\n',1)[0].replace(/"(?:""|[^"])*"/g,'');
  const sep=first.includes('\t')?'\t':first.includes(';')&&!first.includes(',')?';':',';
  const grid:string[][]=[];
  let row:string[]=[],field='',quoted=false,end=false;
  for(let i=0;i<=text.length;i++){
    const c=text[i];
    if(quoted){
      if(c===undefined)throw Error('Close the quoted field.');
      if(c!=='"')field+=c;
      else if(text[i+1]==='"'){field+='"';i++}
      else {quoted=false;end=true}
    }else if(c===sep||c==='\n'||c===undefined){
      if(c===undefined&&!field&&!row.length&&!end)break;
      row.push(field);field='';end=false;
      if(row.length>80||grid.length>5001)throw Error('Use up to 5,000 responses and 80 columns.');
      if(c!==sep){grid.push(row);row=[]}
    }else if(c==='"'&&!field&&!end)quoted=true;
    else if(end||c==='"')throw Error('Check the quotation marks in the file.');
    else field+=c;
  }
  return grid;
}
export function parseSurvey(text:string) {
  return dataset(delimitedRows(text));
}
export function summarise(data:Dataset,column:number,numeric:boolean,missingCode:string,options:string[]=[]) {
  const counts=new Map<string,{label:string;frequency:number}>();
  if(!numeric)options.forEach(label=>counts.set(clean(label),{label,frequency:0}));
  const numbers:number[]=[],invalid:number[]=[];
  let missing=0;
  data.rows.forEach((row,i)=>{
    const value=row[column];
    if(!value || clean(value)===clean(missingCode)){missing++;return}
    if(numeric){
      if(!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(value)||Math.abs(Number(value))>1e12) invalid.push(i+2);
      else numbers.push(Number(value));
    }else{
      let label=value;
      if(options.length){
        const n=answerIndex(options,value);
        if(n<0){invalid.push(i+2);return}
        label=options[n];
      }
      const key=clean(label);
      const entry=counts.get(key)||{label,frequency:0};
      entry.frequency++;counts.set(key,entry);
    }
  });
  const valid=data.rows.length-missing-invalid.length;
  const entries=[...counts.values()];
  const rows=entries.length===1 && valid?[{...entries[0],percentage:100}]:resultData(entries);
  numbers.sort((a,b)=>a-b);
  const mean=numbers.reduce((a,b)=>a+b,0)/numbers.length;
  const stats=numbers.length?{mean,median:(numbers[Math.floor((valid-1)/2)]+numbers[Math.floor(valid/2)])/2,
    min:numbers[0],max:numbers[valid-1],sd:valid>1?Math.sqrt(numbers.reduce((a,b)=>a+(b-mean)**2,0)/(valid-1)):null}:null;
  return {rows,stats,valid,missing,invalid,total:data.rows.length};
}
export type Summary=ReturnType<typeof summarise>;
export function interpretation(s:Summary) {
  if(!s.valid||s.invalid.length)return '';
  const n=(v:number)=>Number(v.toPrecision(6));
  const a=s.stats;
  const base='Valid responses: '+s.valid+' of '+s.total+'. Missing: '+s.missing+'.';
  if(a)return base+' Mean '+n(a.mean)+', median '+n(a.median)+', range '+n(a.min)+' to '+n(a.max)+(a.sd===null?' (sample SD unavailable).':', sample SD '+n(a.sd)+'.');
  if(!s.rows.length)return '';
  const max=Math.max(...s.rows.map(r=>r.frequency));
  const leaders=s.rows.filter(r=>r.frequency===max);
  return base+' '+(leaders.length===1?'Most frequent response: '+leaders[0].label:'Joint most frequent: '+leaders.map(r=>r.label).join(', ')+' (each)')+' — '+max+' of '+s.valid+' ('+leaders[0].percentage+'%).';
}
