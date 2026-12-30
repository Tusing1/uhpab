import type { ChapterSource } from './chapterWorkspace';

// Only these public phrases, never free text or facility names, leave the editor automatically.
const concepts = [
  'waiting time|waiting times|patient waiting time|outpatient waiting time',
  'dtp vaccine|dtp1|dtp3|dpt1|dpt3|pentavalent vaccine',
  'vaccination coverage|vaccine coverage|immunisation coverage|immunization coverage',
  'hand hygiene|handwashing|hand washing','exclusive breastfeeding|exclusive breast feeding','breastfeeding|breast feeding',
  'antenatal care|antenatal attendance|prenatal care|antenatal visits','postnatal care|postpartum care','postpartum haemorrhage|postpartum hemorrhage',
  'pre-eclampsia|preeclampsia','eclampsia','obstructed labour|obstructed labor','birth preparedness','birth asphyxia',
  'newborn care|neonatal care','cord care','low birth weight','kangaroo mother care','early initiation of breastfeeding',
  'family planning|contraception|contraceptive','long acting reversible contraception','emergency contraception',
  'cervical cancer screening|cervical screening','cervical cancer','breast self-examination|breast self examination','breast cancer',
  'adolescent pregnancy|teenage pregnancy','maternal mortality','neonatal mortality','caesarean section|cesarean section',
  'skilled birth attendance|skilled delivery','facility delivery|institutional delivery','respectful maternity care','partograph|partogram',
  'menstrual hygiene','sexual and reproductive health','sexually transmitted infections','gender based violence|intimate partner violence',
  'malaria','mosquito nets|insecticide treated nets','tuberculosis','hepatitis b','hepatitis c','hiv testing','antiretroviral therapy|antiretroviral treatment',
  'post exposure prophylaxis|post-exposure prophylaxis','pre exposure prophylaxis|pre-exposure prophylaxis','hiv','syphilis','hpv vaccine|hpv vaccination',
  'immunisation|immunization|vaccination','diarrhoea|diarrhea','oral rehydration','pneumonia','cholera','typhoid','covid-19','ebola',
  'malnutrition|undernutrition','complementary feeding','anaemia|anemia','nutrition','stunting','sickle cell','diabetes','hypertension',
  'blood pressure','kidney disease','stroke','asthma','epilepsy','cancer','obesity','mental health','postpartum depression','depression',
  'anxiety','alcohol use|alcohol consumption','substance abuse|substance use','smoking','suicide','burnout','occupational stress',
  'patient satisfaction','quality of care','medication adherence','medication errors','self medication','antimicrobial resistance','antibiotic use',
  'infection prevention|infection control','surgical site infection','needle stick injuries|needlestick injuries','medical waste|healthcare waste',
  'pressure ulcers|pressure injuries','pain management','palliative care','wound care','patient safety','nursing care','nursing process',
  'nursing documentation','blood donation','blood transfusion','first aid','cardiopulmonary resuscitation','basic life support',
  'clinical placement|clinical learning','absenteeism','academic performance','job satisfaction','oral hygiene','sanitation','water treatment',
  'health seeking behaviour|health seeking behavior','patient education','nutrition counselling','childbirth','midwifery'
].map(row=>row.split('|'));
const plain=(s:unknown)=>typeof s==='string'?s.replace(/<[^>]*>/g,' ').replace(/&amp;/gi,'&').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/&nbsp;/gi,' ').replace(/\s+/g,' ').trim():'';
const norm=(s:string)=>' '+plain(s).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()+' ';
export function topicPhrases(title:string) {
  const focus=norm(title.split(/\b(?:among(?:st)?|at|in patients|in mothers|in nurses|in children)\b/i)[0]);
  if (/\bwaiting times?\b/.test(focus) && /\b(?:outpatients?|opd)\b/i.test(title))
    return ['waiting time','waiting times','outpatient'];
  return concepts.map(synonyms=>({synonyms,index:Math.min(...synonyms.map(s=>focus.indexOf(norm(s))).filter(i=>i>=0))}))
    .filter(c=>Number.isFinite(c.index)).sort((a,b)=>a.index-b.index||b.synonyms[0].length-a.synonyms[0].length)[0]?.synonyms || [];
}
type Paper={
  id:string; pmid?:string; source:string; pubYear:string; title:string; doi?:string; abstractText:string; pageInfo?:string;
  authorList?:{author?:{lastName?:string; initials?:string; firstName?:string; collectiveName?:string}[]};
  journalInfo?:{journal?:{title?:string};volume?:string;issue?:string};
  pubTypeList?:{pubType?:string[]}; isRetracted?:string;
};
const choice=(values:string[])=>values.length>1?'('+values.join(' OR ')+')':values[0];
const region=['Uganda','Kenya','Tanzania','Rwanda','Burundi','Ethiopia','South Sudan','East Africa','Africa'];
export const paperRegion=(s:ChapterSource)=>region.findIndex(t=>norm(s.title+' '+s.notes).includes(norm(t)));
function finding(text:string, outpatient=false) {
  // Retain complete abstract sentences for inspection. A title alone is never a finding.
  // "Health outcomes" in the background is not the start of the results.
  const heading = /(?:^|\s)(?:results?|findings|outcomes)(?: and discussion)?\s*:\s*/i;
  const parts = heading.test(text) ? text.split(heading) :
    text.split(/(?:^|[.!?]\s+)(?:results?|findings|outcomes)(?: and discussion)?\.?\s+/i);
  const body=(parts.length>1?parts.slice(1).join(' '):text).split(/\b(?:conclusion[s]?|interpretation|trial registration|keywords)\s*[:.]/i)[0];
  const sentences=body.split(/(?<=[.?!])\s+(?=[A-Z0-9])/).filter(s=>s.length>=35&&s.length<550&&!/^(?:objectives?|background|methods?|aims?|trial registration)\b/i.test(s));
  const matches=sentences.filter(s=>!/(?:^|\s)(?:objectives?|aim(?:s|ed)?|sought to|designed to|purpose (?:of|was)|we (?:investigated|examined|assessed|explored)|protocol|will be|will evaluate|we propose|trial registration)\b/i.test(s)&&/\b(?:reported|observed|identified|showed|found|associated|barriers?|facilitators?|increased|decreased|experienced|revealed|indicated|determinants?|challenges?|predictors?|higher|lower)\b|\d\s*%/i.test(s));
  if(!matches.length) return '';
  if(outpatient)matches.sort((a,b)=>Number(/wait(?:ing)?\s+time|patient flow|queue/i.test(b))-Number(/wait(?:ing)?\s+time|patient flow|queue/i.test(a)));
  const best=matches.find(s=>!/\b(?:were aged|response rate|participants were enrolled|were interviewed|were recruited)\b/i.test(s))||matches[0];
  const second=matches.find(s=>s!==best&&best.length+s.length<550);
  return [best,second].filter(Boolean).join(' ');
}
export function publishedStudy(row:Paper,terms:string[],year=new Date().getFullYear()):ChapterSource|null{
  const pmid=String(row?.pmid||row?.id||'');
  const title=plain(row?.title).replace(/\.$/,'');
  const abstract=plain(row?.abstractText);
  if(row?.source!=='MED'||!/^\d{4,10}$/.test(pmid)||!title||!abstract||row.isRetracted==='Y'||
    !/^\d{4}$/.test(row.pubYear)||+row.pubYear<year-10||+row.pubYear>year||
    /retract|erratum|correction:|withdrawn|study protocol|preprint|expression of concern/i.test(title+' '+(row.pubTypeList?.pubType||[]).join(' '))||
    !terms.some(s=>norm(title+' '+abstract).includes(norm(s))))return null;
  const journal=plain(row.journalInfo?.journal?.title).replace(/\b[a-z][a-z]+\b/g,(word,at)=>at&&/^(the|and|of|for|in|on|or|with|to|at|by)$/.test(word)?word:word[0].toUpperCase()+word.slice(1));
  const volume=plain(row.journalInfo?.volume), issue=plain(row.journalInfo?.issue);
  const pages=plain(row.pageInfo).replace(/(\d)-(?=\d)/g,'$1–');
  const people=row.authorList?.author;
  const result=finding(abstract,isOutpatientSearch(terms));
  if(!journal||!result||!Array.isArray(people)||!people.length)return null;
  const surnames=people.map(a=>plain(a?.lastName)||plain(a?.collectiveName));
  if(surnames.some(n=>!n||n.length>125||/[<>[\]{}]/.test(n)))return null;
  const names=people.map((a,i)=>{
    const initials=plain(a.initials)||plain(a.firstName).split(/[\s-]+/).map(w=>w[0]).join('');
    const letters=Array.from(initials.toUpperCase().replace(/[^\p{L}]/gu,'')).map(x=>x+'.').join(' ');
    return surnames[i]+(letters&&a.lastName?', '+letters:'');
  });
  const authors=names.length===1?names[0]:names.length>20?names.slice(0,19).join(', ')+', … '+names.at(-1):names.slice(0,-1).join(', ')+', & '+names.at(-1);
  const byline=surnames.length>2?surnames[0]+' et al.':surnames.join(' & ');
  const doi=plain(row.doi).toLowerCase();
  const url=/^10\.\d{4,9}\/[-._;()/:a-z0-9]+$/.test(doi)?'https://doi.org/'+doi:'https://pubmed.ncbi.nlm.nih.gov/'+pmid+'/';
  const publication=journal+(volume?', '+volume:'')+(issue?'('+issue+')':'')+(pages?', '+(/^\d+$/.test(pages)&&!issue?'Article ':'')+pages:'');
  const apaReference=authors+' ('+row.pubYear+'). '+title+(/[?!]$/.test(title)?' ':'. ')+publication+'. '+url;
  if(apaReference.length>1450||/[<>]/.test(apaReference))return null;
  const place=region.find(place=>norm(abstract).includes(norm(place)));
  const methods=abstract.match(/\b(?:methods?|setting)\s*[:.]?\s+([^.!?]{24,220}[.!?])/i)?.[1];
  return {id:'pubmed-'+pmid,title,year:String(row.pubYear),authors,citationText:'('+byline+', '+row.pubYear+')',apaReference,url,
    notes:[place?'Abstract mentions '+place+'.':'',methods,result].filter(Boolean).join(' '),intendedUse:'',location:'Abstract',pmid,journal,volume};
}
export const isOutpatientSearch=(terms:string[])=>terms.includes('waiting time')&&terms.includes('outpatient');
export const outpatientStudy=(title:string)=>/\b(out[ -]?patients?|opd|primary (?:health )?care|ambulatory|health facilities|health insurance|client satisfaction)\b/i.test(title)
  && /\b(wait(?:ing)?|time|flow|queues?|satisfaction|experiences?|perspectives?|perceptions?|quality|responsiveness|preferences|choice|scheduling)\b/i.test(title)
  && !/\b(surgery|surgical|transplant|oncology|psychiatric|psychiatry|mental (?:health|illness)|paediatric|pediatric|children|emergency|referral to|chemotherapy|radiotherapy|psychotherapy|appointments?|specialist|equipment|pharmacy|wound care|pain intensity|diagnostic testing|online scheduling)\b/i.test(title);
export async function searchStudies(phrases:string[],request:typeof fetch=fetch,signal?:AbortSignal):Promise<ChapterSource[]>{
  const terms=phrases.filter(s=>/^[\p{L}0-9 '-]{3,80}$/u.test(s)&&s.trim().split(/\s+/).length<=9).slice(0,3);
  if(!terms.length)throw Error('Enter a short public health topic without names or facility details.');
  const year=new Date().getFullYear();
  const focus=isOutpatientSearch(terms)
    ? '(TITLE_ABS:"waiting time" OR TITLE_ABS:"waiting times") AND (TITLE_ABS:outpatient OR TITLE_ABS:outpatients OR TITLE_ABS:"primary care" OR TITLE_ABS:OPD)'
    : choice(terms.map(t=>'TITLE_ABS:"'+t+'"'));
  const locations=['TITLE_ABS:Uganda',choice(region.slice(1).map(t=>'TITLE_ABS:"'+t+'"')),''];
  if(isOutpatientSearch(terms))locations.splice(2,0,'(TITLE_ABS:Nigeria OR TITLE_ABS:Ghana OR TITLE_ABS:"South Africa")');
  const parts=await Promise.allSettled(locations.map(async location=>{
    const queryFocus=isOutpatientSearch(terms)&&location==='TITLE_ABS:Uganda'
      ? '(TITLE_ABS:"waiting time" OR TITLE_ABS:"waiting times" OR (TITLE_ABS:outpatient AND TITLE_ABS:"patient satisfaction"))'
      : focus;
    const query=['SRC:MED','HAS_ABSTRACT:y','PUB_YEAR:['+(year-10)+' TO '+year+']',queryFocus,location].filter(Boolean).join(' AND ');
    const params=new URLSearchParams({query,format:'json',resultType:'core',pageSize:isOutpatientSearch(terms)?'65':'30'});
    const controller=new AbortController();
    const cancel=()=>controller.abort();
    if(signal?.aborted)cancel();
    signal?.addEventListener('abort',cancel,{once:true});
    const timer=setTimeout(cancel,12500);
    try{
      const response=await request('https://www.ebi.ac.uk/europepmc/webservices/rest/search?'+params,{
        signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'
      });
      if(!response.ok)throw Error('Search failed');
      const payload=await response.json();
      const rows=payload?.resultList?.result;
      if(!Array.isArray(rows))throw Error('Invalid search response');
      return rows.flatMap((row:Paper)=>{const paper=publishedStudy(row,terms,year);return paper?[paper]:[]});
    }finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);}
  }));
  if(parts.every(p=>p.status==='rejected'))throw Error('Europe PMC did not respond. Retry the search or save a source with a finding.');
  const seen=new Set<string>();
  const unique=parts.flatMap(p=>p.status==='fulfilled'?p.value:[]).filter(s=>{
    const title=norm(s.title);
    if(seen.has(s.url)||seen.has(title)||seen.has(s.id))return false;
    seen.add(s.url);seen.add(title);seen.add(s.id);return true;
  });
  const rank=(s:ChapterSource)=>{const r=paperRegion(s);return (r<0?3:r===0?0:r===8?2:1)*10+(terms.some(t=>norm(s.title).includes(norm(t)))?0:40)};
  return unique.sort((a,b)=>rank(a)-rank(b)||Number(b.year)-Number(a.year));
}
