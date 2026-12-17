import {answerIndex, clean, dataset, type Question} from './studyData';

// Undefined = not entered yet. An explicit unanswered choice becomes a blank CSV cell.
export type Entry = (string | undefined)[];
export function choices(q:Question):[string,string][] {
  if(q.paper) return [...q.paper.codes.map((code,i):[string,string]=>[code,q.options[i]]),...q.paper.excluded];
  return q.options.map((s,i)=>[String(i+1),s]);
}
export function eligibility(q:Question,questions:Question[],values:Entry) {
  if(!q.askIf)return 'eligible';
  const rule=q.askIf;
  const i=questions.findIndex(item=>item.code===rule.code);
  if(i<0||!values[i])return 'unknown';
  const options=questions[i].options;
  return options[answerIndex(options,values[i])]===rule.answer?'eligible':'skip';
}
export function entryRow(questions:Question[],id:string,values:Entry){
  if(!/^[A-Za-z0-9_-]{1,24}$/.test(id))throw Error('Use a short anonymous record code with letters, digits, hyphens or underscores.');
  const answers=questions.map((q,i)=>{
    const state=eligibility(q,questions,values);
    if(state==='unknown') throw Error(q.code+': check '+q.askIf!.code+' to establish eligibility.');
    if(state==='skip')return '';
    const value=values[i]?.trim();
    if(value===undefined)throw Error(q.code+': enter an answer or mark it unanswered.');
    if(value==='')return '';
    if(q.options.length){
      if(!choices(q).some(([v])=>v===value))throw Error(q.code+': check the answer code.');
    }else if(!/^-?(?:\d+\.?\d*|\.\d+)$/.test(value)||Math.abs(Number(value))>1e12)
      throw Error(q.code+': enter a number between -1 trillion and 1 trillion.');
    return value;
  });
  if(!answers.some(Boolean))throw Error('Check the original form. No answers were entered.');
  return [id,...answers];
}
export function recordEntry(questions:Question[],rows:string[][],id:string,values:Entry,index=rows.length){
  const row=entryRow(questions,id.trim(),values);
  if(index<0||index>rows.length||index>=5000)throw Error('Use up to 5,000 records.');
  if(rows.some((r,i)=>i!==index&&clean(r[0])===clean(row[0])))throw Error('That record code is already entered. Select the existing record to correct it.');
  const next=rows.slice();
  next[index]=row;
  return next;
}
export function entryData(questions:Question[],rows:string[][]){
  return dataset([['record_id',...questions.map(q=>q.code)],...rows]);
}
