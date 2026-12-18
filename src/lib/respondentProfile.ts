import {unsafeAggregateLabel} from './responseBatch';
import {resultData} from './resultPresentation';
import {analysisState,isSimulatedResponseData,managed} from './responseAnalysis';
import {reviewedRecordCount} from './reportTransition';
import {getComponentContent} from './studentContent';

export type Characteristic={name:string;categories:{label:string;frequency:string}[];missing:string};
type Chapters=Record<string,any>;
const caption='Table 4.1: Socio-demographic characteristics';
const clean=(s:string)=>s.trim().replace(/ +/g,' ');
const key=(s:string)=>clean(s).toLowerCase();
const escape=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
export function profileSize(c:Chapters){
  const html=getComponentContent(c,'chapter4','demographicCharacteristics');
  const match=html?.match(/Table 4\.1: Socio-demographic characteristics \(n=(\d+)\)/i);
  return match?Number(match[1]):undefined;
}

export function profileConflict(c:Chapters){
  const register=c._tableFigureRegister||[];
  if(register.some((t:any)=>t.objectiveKey==='demographics'||(t.type==='Table'&&t.managedBy!==managed)))
    return 'Check existing registered tables before adding a new Table 4.1. Keep only one demographic table.';
  if(!register.some((t:any)=>t.type==='Table'))return '';
  const content=Object.entries(c).filter(([k])=>/^chapter[1-5]$/.test(k))
    .flatMap(([,s])=>Object.values(s||{})).filter(v=>typeof v==='string').join(' ').replace(caption,'');
  return /\btables?\s+4\.\d/i.test(content)?'Check existing Chapter Four table references before renumbering the findings.':'';
}

function number(text:string){
  if(!/^(0|[1-9]\d{0,3})$/.test(text)||Number(text)>5000)throw Error('Enter whole counts from 0 to 5,000. A blank is not zero.');
  return Number(text);
}
function label(s:string){
  const value=clean(s);
  if(!value||value.length>100||unsafeAggregateLabel(value)||/^(?:missing|unanswered|not recorded|no response)$/i.test(value))
    throw Error('Use short, anonymous labels. Enter missing responses separately.');
  return value;
}

export function buildRespondentProfile(c:Chapters,title:string,size:string,groups:Characteristic[]){
  const error=profileConflict(c);
  if(error)throw Error(error);
  if(analysisState(c)==='stale')throw Error('Refresh the response analysis before preparing section 4.1.');
  const n=number(size);
  if(!n)throw Error('Enter the number analysed, not the planned sample.');
  const reviewed=reviewedRecordCount(c);
  if(reviewed&&reviewed!==n)throw Error('The reviewed analysis contains '+reviewed+' records. Reconcile the counts first.');
  if(!groups.length||groups.length>20)throw Error('Include between one and twenty characteristics.');
  if(new Set(groups.map(g=>key(g.name))).size!==groups.length)throw Error('Each characteristic should appear once.');
  const simulated=isSimulatedResponseData(c,title);
  const sentences:string[]=[];
  const rows:string[][]=[];
  for(const group of groups){
    const name=label(group.name);
    const missing=number(group.missing);
    const counts=group.categories.map(r=>({label:label(r.label),frequency:number(r.frequency)}));
    if(counts.length>40)throw Error('Use at most 40 categories per characteristic.');
    const valid=counts.reduce((sum,r)=>sum+r.frequency,0);
    if(valid+missing!==n)throw Error(name+': categories and missing add to '+(valid+missing)+', expected '+n+'.');
    const answers=resultData(counts);
    if(!answers.length)throw Error(name+': supply distinct categories with at least one valid response.');
    for(const [i,r] of answers.entries())rows.push([i?'':name,r.label,String(r.frequency),r.percentage+'%']);
    if(missing)rows.push(['','Missing',String(missing),'Not included']);
    const high=Math.max(...answers.map(r=>r.frequency));
    const leaders=answers.filter(r=>r.frequency===high);
    const lead=leaders.map(r=>'“'+r.label+'”').join(' and ');
    const ratio=high+' of '+valid+' ('+leaders[0].percentage+'%)';
    if(leaders.length>1){
      sentences.push('For '+name+', '+(leaders.length>3?'the leading categories':lead)+' were tied at '+ratio+' each.');
    }else{
      const description=high===valid?'all':high*2>valid?'a majority of':high*2===valid?'half of':'the largest share of';
      sentences.push('For '+name+', '+lead+' accounted for '+description+' the valid responses, '+ratio+'.');
    }
  }
  const headers=['Characteristic','Category','Frequency','Percentage'];
  const row=(r:string[],tag:string)=>'<tr>'+r.map(v=>'<'+tag+'>'+escape(v)+'</'+tag+'>').join('')+'</tr>';
  const note=(simulated?'SIMULATED DATA ONLY. ':'')+'Percentages use valid responses for each characteristic.';
  const narrative=sentences.slice(0,2).join(' ');
  const html='<p>'+caption+' (n='+n+')</p><table>'+row(headers,'th')+rows.map(r=>row(r,'td')).join('')+
    '</table><p>'+escape(narrative)+'</p><p>'+note+'</p>';
  return {headers,rows,html,narrative,note};
}
