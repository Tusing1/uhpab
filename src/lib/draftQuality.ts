import { manuscriptPlainText } from './manuscriptContent';
import { extractResearchCitations } from './researchCitations';
import { referenceRisks } from './sourceReview';
import { draftWarnings, previewChecks } from './proposalNotes';
import {readResearchList} from './researchFormulation';

export function variableTableIssues(html:string,objectives:string) {
  const goals=readResearchList(objectives).filter(x=>/^to\s/i.test(x));
  if(goals.length<2 || goals.length>3 || !/<table\b/i.test(html))return [];
  const rows=Array.from(html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi),m=>manuscriptPlainText(m[1]).toLowerCase());
  rows.shift();
  if(rows.length!==goals.length)return ['Use one row for each of the '+goals.length+' specific objectives. Describe shared outcomes below the table.'];
  const key=(value:string)=>value.toLowerCase().replace(/[\s-]/g,'');
  const issues:string[]=[];
  goals.forEach((goal,i)=>{
    const category=goal.match(/^to\s+\w+\s+(?:the\s+)?(individual|socio[- ]?economic|health[- ]facility)(?:[- ]related)?\s+factors\b/i)?.[1];
    if(category && !key(rows[i]).includes(key(category)))issues.push('Check row '+(i+1)+': objective '+(i+1)+' covers '+category+' factors.');
  });
  return issues;
}

function percentages(text:string) {
  return Array.from(text.matchAll(/\b(\d+(?:\.\d+)?)\s*(?:%|per\s+cent\b|percent\b)/gi), m=>Number(m[1]));
}

export function instrumentChecks(html:string, notes:string) {
  const issues:string[]=[];
  const respondent=html.split(/<h[2-6]\b[^>]*>(?:(?!<\/h[2-6]>)[\s\S])*?(?:analyst|scoring key|answer key|coding guide)/i)[0];
  const matrixRows = new Set<string[]>();
  const rows=respondent.split(/<\/?table\b[^>]*>/i).flatMap(table=>{
    const group=Array.from(table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi), m=>
      Array.from(m[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi), c=>manuscriptPlainText(c[1]).trim()));
    const header=group[0];
    // A source checklist records free text, not participant response options.
    if(header?.length===3 && /^item$/i.test(header[0]) && /^required information$/i.test(header[1]) && /^entry$/i.test(header[2]))return [];
    if(header?.length>=4 && /question|statement|item/i.test(header[1]) && header.slice(2).every(Boolean) &&
      new Set(header.slice(2).map(v=>v.toLowerCase())).size===header.length-2) {
      for(const row of group.slice(1)) if(row.length===header.length) matrixRows.add(row);
    }
    return group;
  });
  const items=rows.filter(row=>row.length && /^[A-Z]{1,4}\d+[.)]?$/i.test(row[0]));
  const codes=items.map(row=>row[0].replace(/[.)]$/,'').toUpperCase());
  const duplicates=codes.filter((code,i)=>codes.indexOf(code)!==i);
  if(duplicates.length) issues.push('Repeated questionnaire codes: '+[...new Set(duplicates)].join(', ')+'. Give each item a unique code.');
  const seen=new Map<string,string>();
  for(const row of items){
    const [label,prompt='',answers='']=row;
    const key=prompt.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
    // Do not collapse different time windows, negations or ages at a past event.
    const age=/^(?:(?:what is |please state )?your (?:current )?age(?: group| band| in years)?|age(?: group| band| in years)?|how old are you(?: now)?|which age (?:group|band) (?:do you belong to|are you in))$/.test(key);
    const field=age?'current age':key;
    if(!field||(!age&&field.length<10))continue;
    const first=seen.get(field);
    if(first&&first!==label)issues.push('Check '+first+' and '+label+': '+(age?'current age is requested twice.':'the same question appears twice.')+' Keep a repeat only if the study design requires it.');
    else seen.set(field,label);
    if(!answers&&!matrixRows.has(row)&&items.some(row=>row.length>=3))issues.push('Check the response choices for '+label+'.');
  }
  const missing=[...new Set(notes.match(/\b[A-Z]\d{1,2}\b/g))].filter(code=>!codes.includes(code));
  if(missing.length) issues.push('Check item codes against the notes. Not found in the first column: '+missing.join(', ')+'.');
  if(!rows.length && /\bquestionnaire\b/i.test(notes)) issues.push('Check the response layout. No questionnaire table was found.');
  const weak=rows.filter(row=>/\b(?:don.t you agree|surely|obviously|as a good|always and without fail)\b/i.test(row.join(' ')) ||
    /\b(?:water and soap|soap and water|available and affordable|knowledge and practice|clean and accessible)\b/i.test(row[1]||'') ||
    (row[1]?.match(/\?/g)?.length||0)>1);
  if(weak.length) issues.push('Check for leading wording or two questions sharing one answer: '+weak.slice(0,3).map(row=>(row[0]+' '+row[1]).slice(0,70)).join('; ')+'.');
  return issues;
}

// These are review prompts, not evidence verification or automatic marks.
export function draftQuality(section:string,id:string,html:string,notes:string,refs:string) {
  const metrics=previewChecks(section,id,html);
  const text=manuscriptPlainText(html);
  const issues=[...metrics.issues,...draftWarnings(notes,text)];
  const recordSource=/\b(?:record review|review of .{0,25}records|patient files?|medical records?)\b/i;
  if(id==='studyVariables' && recordSource.test(text) && !recordSource.test(notes))
    issues.push('The variables add a record source not stated in the study notes. Check which items are interview-only before using it.');
  if (id==='studyDesign' && /\b(?:cross[ -]?sectional|one[- ]visit survey)\b/i.test(notes)
      && !/\bcross[ -]?sectional\b/i.test(text))
    issues.push('The draft does not name the planned cross-sectional design. Check the study design before inserting.');
  const definedStep=/\bk\s*(?:=|is\b|will be\b|equals\b)[^.;]{1,110}(?:divided by|[\/÷])/i.test(text)
    && /\b(?:add(?:ing)?\s+k|k\s+(?:is |will be )?added|multiples of k)\b/i.test(text);
  const randomStart=/\brandom(?:ly)?\b[^.;]{0,50}\b(?:start(?:ing)?|first|initial|number)\b|\b(?:start(?:ing)?|first|initial)\b[^.;]{0,50}\brandom(?:ly)?\b/i.test(text.replace(/\bsystematic random sampling\b/gi,'systematic sampling'));
  if (id==='samplingMethod' && /\bsystematic (?:random )?sampling\b/i.test(notes)
      && (!/\bsystematic\b/i.test(text) || !randomStart || (!definedStep && !/\b(?:interval|every)\b/i.test(text))))
    issues.push('Check systematic sampling: explain the interval, random start and how each later patient is selected.');
  if(['background','statementOfProblem','body'].includes(id)) {
    const known=new Set(percentages(notes));
    const extra=[...new Set(percentages(text))].filter(n=>!known.has(n));
    if(extra.length) issues.push('Check percentages not found in the study notes: '+extra.slice(0,5).map(n=>n+'%').join(', ')+'. Verify the population and denominator.');
    if(id==='body' && metrics.words>1850) issues.push('Review the literature length. Combine repeated comparisons and check the rendered page count before submission.');
    if(/\b(?:non[- ]?adherence|low (?:compliance|adherence)) (?:proves|indicates|shows|demonstrates) (?:that )?barriers\b/i.test(text))
      issues.push('Low adherence alone does not identify barriers. Separate observed practice from reported explanations.');
    if(id==='background' && metrics.words>400 && !metrics.issues.some(issue=>issue.startsWith('Shorten')))  issues.push('The background exceeds the 400-word preview target. Keep the closest comparisons and move detailed study summaries to Chapter Two.');
    for(const line of notes.split(/\r?\n/)) {
      if(!/\b(?:student observations|students (?:as observers|observed staff|conducted observations))\b/i.test(line)) continue;
      const author=line.trim().split(/\s/)[0];
      if(author.length<3) continue;
      const at=text.indexOf(author);
      if(at>=0 && /\b(?:observed (?:nursing )?students|students were observed)\b/i.test(text.slice(at,at+150)))
        issues.push('Check who observed whom in '+author+'. The notes describe students as observers, not the observed group.');
    }
    const citations=extractResearchCitations(text);
    if(!citations.length && metrics.words>=40) issues.push('No author-year citation detected. Link the evidence to a saved reference.');
    if(citations.length) issues.push(...referenceRisks(refs).slice(0,2));
    if(/\b(?:no (?:previous )?(?:studies|research) (?:exist|have|has)|the first ever study)\b/i.test(text))
      issues.push('Avoid claiming that no studies exist. Describe the gap in the evidence actually reviewed.');
  }
  if(id==='sampleSize') {
    const margin=text.match(/(\d+(?:\.\d+)?)\s*%\s*margin of error|margin of error (?:of )?(\d+(?:\.\d+)?)\s*%/i);
    const divisor=text.match(/(?:divided by|\/)\s*\(?\s*(0?\.\d+)\s*\)?\s*(?:squared|²|\^2)/i);
    if(margin && divisor && Math.abs(Number(margin[1]||margin[2])-Number(divisor[1])*100)>0.00001)
      issues.push('Margin of error mismatch: the formula uses '+divisor[1]+' but the text states '+(margin[1]||margin[2])+'%. Recalculate before accepting.');
  }
  if(/\b(?:guarantees?|will (?:eliminate|ensure improved|prevent all)|will directly (?:improve|reduce))\b/i.test(text.replace(/\b(?:cannot|does not|will not|may not|no) guarantees?\b/gi,'')))
    issues.push('Distinguish intended benefits from guaranteed outcomes.');
  if(/\b(?:ethical (?:clearance|approval)|permission|consent) (?:has been|was|had been|is already) (?:granted|obtained|secured)\b/i.test(text.replace(/\bno\s+(?:ethical (?:clearance|approval)|permission|consent)\b/gi,'')))
    issues.push('Verify the approval record before describing permission as granted.');
  if(section==='chapter3' || id==='tools'){
    if(/\bcross[- ]sectional\b/i.test(notes) && /\b(?:will (?:prove|establish|demonstrate) (?:a )?caus|will (?:use|employ|adopt) (?:a |an )?(?:prospective cohort|longitudinal|experimental))\w*/i.test(text))
      issues.push('Reconcile this claim with the cross-sectional design. It cannot establish causation.');
    if(/\bsimple random\b/i.test(notes) && /\b(?:convenience|purposive|snowball) sampling\b/i.test(text))
      issues.push('The notes specify simple random selection. Check the different sampling method in this draft.');
    if(/\b(?:self[- ]reported|self[- ]report)\b/i.test(notes) && /\b(?:will (?:directly )?observe (?:each|the|all)|will be directly observed)\b/i.test(text))
      issues.push('Check the measurement method: self-report and observation are different.');
  }
  if(id==='tools') issues.push(...instrumentChecks(html,notes));
  return {...metrics,issues:[...new Set(issues)]};
}
