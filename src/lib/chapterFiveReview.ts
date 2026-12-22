import {reviewObjectives} from './literatureNotes';
import {comparisonChoices} from './objectiveWriting';
import {extractResearchCitations} from './researchCitations';
import {paragraphs,resultSentence,synthesisPreviews} from './researchSynthesis';
import {getComponentContent} from './studentContent';

export function recommendationGaps(text:string){
  const gaps:string[]=[];
  const role=/\b(?:team|office|officer|department|management|staff|administrat\w+|board|district|coordinator\w*|tutors?|supervisors?|lecturers?|leaders?|managers?|clinicians?|schools?|nurses?|workers?|midwi\w+|facilitators?|ministry|hospital|in[- ]charge|committees?|students?|teachers?|directors?|head|facilit\w+|authorit\w+)\b/i;
  if(!role.test(text))gaps.push('who is responsible');
  const assignment=/^(?:For training only:\s*)?(?:The )?(?:tutors?|supervisors?|students?|lecturers?) to (?:assign|run|review|compare|check|prepare|audit|discuss|record|conduct|use|demonstrate|practise|verify)\b/i;
  if(!assignment.test(text.trim())&&!/\b(?:should|could|must|needs? to|recommend\w*|is to|are to|ought to)\s+\w+/i.test(text))gaps.push('the action');
  if(!/\b(?:using|through|by (?!next|the end)|with|via|comparing|against [^.!?]{0,40}(?:examples?|checklists?|records?)|monitor\w*|audit\w*|checklists?|register|training|workshops?|sessions?|supervision|records?|meetings?|reviewing|review totals|logging|counsel(?:ling)?\b[^.!?]*\b(?:at|during)\s+discharge)\b/i.test(text))gaps.push('how to carry it out');
  if(!/\b(?:(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+(?:19|20)\d{2}|by the end of (?:the |this )?(?:week|month|term|semester|session|year)|before|after|within|during|every|prior to|next|weekly|fortnightly|daily|monthly|quarterly|annually|each|by\s+(?:\w+\s+)?\d{4})\b/i.test(text))gaps.push('when');
  return gaps;
}

// Language cues are prompts for review, never proof or automatic marks.
export function chapterFiveReview(chapters:Record<string,any>){
  const objectives=reviewObjectives(chapters);
  const discussion=paragraphs(getComponentContent(chapters,'chapter5','discussionOfFindings'));
  const recommendations=paragraphs(getComponentContent(chapters,'chapter5','recommendations'));
  const sections=new Map<number,string[]>();
  const actions:string[]=[];
  let current=0;
  for(const p of discussion){
    const heading=p.match(/^(?:5\.1\.\d+\s+)?Objective\s+(\d+)\s*[:.]/i);
    if(heading){
      current=Number(heading[1]);
      if(!sections.has(current))sections.set(current,[]);
    }
    if(current)sections.get(current)?.push(p);
  }
  const sources=comparisonChoices(chapters);
  const matched=new Set(sources.map(s=>extractResearchCitations(s.sentence)[0].key));
  const checks:string[]=[];
  if(discussion.length){
    if(sections.size&&objectives.length){
      if([...sections.keys()].some((n,i)=>n!==i+1))checks.push('Check the order of the discussion against the specific objectives.');
      objectives.forEach((_,i)=>{if(!sections.has(i+1))checks.push('Locate the discussion for objective '+(i+1)+'.')});
    }
    if(!sections.size)sections.set(0,discussion);
    for(const [number,lines] of sections){
      const text=lines.join(' ');
      const gaps:string[]=[];
      const citations=extractResearchCitations(lines.join('\n\n'));
      if(!citations.length)gaps.push('a cited comparison');
      else if(citations.some(c=>!matched.has(c.key)))gaps.push('a matching Chapter Two statement and readable reference for '+citations.filter(c=>!matched.has(c.key)).map(c=>c.text).join(', '));
      if(!/\b(?:compar\w*|whereas|contrast\w*|both|unlike|differ\w*|simil\w*|agree\w*|consistent with|in line with|also|however)\b/i.test(text))gaps.push('how the findings compare');
      if(!/\b(?:suggest\w*|may|might|could|reflect\w*|impl\w*|limit\w*|indicat\w*|cannot|does not|did not|caution|interpret\w*|not equivalent)\b/i.test(text))gaps.push('your interpretation and its limits');
      if(gaps.length)checks.push((number?'Objective '+number:'Discussion')+': check '+gaps.join('; ')+'.');
    }
  }
  const actionLines=recommendations.filter(line=>!/^Objective \d+[:.]/i.test(line)||/\b(?:could|should|must)\b/i.test(line));
  const distinct=new Set(actionLines.map(p=>p.toLowerCase().replace(/^for training only:\s*/,'').replace(/^\d+[.)]\s*/,'')));
  if(recommendations.length){
    if(distinct.size<objectives.length)actions.push('Check for a distinct action linked to each of the '+objectives.length+' objectives. Only '+distinct.size+' separate recommendation paragraphs detected.');
    for(const [i,line] of actionLines.entries()){
      const gaps=recommendationGaps(line);
      if(gaps.length)actions.push('Recommendation '+(i+1)+': check '+gaps.join(', ')+'.');
    }
  }
  // Compute only for the expanded report tool. A citation key alone does not
  // establish which of several findings from the same paper was discussed.
  function evidenceLinks(){
    if(!discussion.length)return [];
    const previews=synthesisPreviews(chapters,'chapter5','conclusions');
    return objectives.map((objective,i)=>{
      const lines=sections.get(i+1)||[];
      const findings=previews.filter(p=>p.supported&&p.number===i+1).flatMap(p=>{
        const fact=p.reported||resultSentence(p.finding);
        const legacy=p.finding.measure+' '+resultSentence(p.finding);
        const text=lines.find(l=>l===fact||(l===legacy&&fact===p.code+': '+l));
        return text?[text]:[];
      });
      const studies=sources.filter(s=>lines.includes(s.sentence));
      const action=distinct.size===objectives.length&&actionLines.length===objectives.length?actionLines[i]:'';
      return {objective,findings,studies,action};
    });
  }
  return {checks,actions,evidenceLinks};
}
