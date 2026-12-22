// Lifetime screening history does not have a clinic or survey-period cut-off.
// It also cannot tell us the date of the last screening.
export function lifetimeConflict(measure:string,text:string){
  if(!/\bever\b/i.test(measure)||!/\bscreen\w*/i.test(measure))return false;
  return /\b(?:cannot|does not|do not|did not|unable to)\s+(?:distinguish|separate|differentiate)\s+(?:between )?never[- ]screened\b/i.test(text)||
    /\bscreening (?:offered |done |performed )?(?:elsewhere|at another (?:site|facility|hospital))\b[^.!?]{0,65}\b(?:not capture\w*|excluded|missed)\b/i.test(text)||
    /\b(?:question|item|survey) (?:was |is )?(?:limited|restricted) to (?:screening |tests? )?(?:during|within|at this)\b/i.test(text);
}

// Remove only the limitation, not later claims in the same sentence.
export function causalClaim(value:string) {
  const remaining = value
    .replace(/\b(?:cannot|could not|can['’]t) be attributed to (?:a|any) (?:specific |single )?cause\b/gi,'')
    .replace(/\bno cause(?: or frequency of visits)? can be (?:attributed|inferred|concluded|established)\b/gi,'')
    .replace(/\bnot (?:measured|established|proven) causes?\b/gi,'')
    .replace(/\bwithout (?:assuming|implying|establishing|proving|inferring|demonstrating|claiming) (?:a |any )?(?:causes?|causation|causal (?:link|effect|relationship)s?)\b/gi,'')
    .replace(/\b(?:cannot|can not|could not|does not|did not|do not|will not|unable to|can['’]t)\s+(?:establish|prove|infer|demonstrate|determine|show|identify|explain)\s+(?:actual (?:hand hygiene )?behaviou?r or )?(?:(?:a|the|its|any) )?(?:causes?|causation|causal (?:effects?|relationships?|links?))\b/gi, '')
    .replace(/\b(?:association|correlation)\s*,?\s*(?:is\s+|does\s+)?not\s+(?:imply\s+)?causation\b/gi, '');
  return /\b(?:causes?|caused|causation|causal (?:effects?|relationships?|links?))\b/i.test(remaining);
}

export function withoutProtocolBounds(value:string, context:string) {
  const normal=(s:string)=>s.toLowerCase().replace(/\s+/g,' ').replace(/[–-]/g,' to ');
  const saved=normal(context);
  return value.replace(/\b(?:(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+(?:19|20)\d\d|aged\s+\d+\s*(?:to|[-–])\s*\d+(?:\s+years)?|\d+\s+(?:completed\s+)?(?:days|weeks|months|years))\b/gi,
    bound=>new RegExp('\\b'+normal(bound)+'\\b').test(saved) ? '' : bound);
}

export function majorityLabel(valid:number, rows:{frequency:number;label:string}[]) {
  return rows.find(row=>row.frequency*2>valid)?.label;
}

// A survey date is not a publication year or a local result. Only recognise
// complete age and named-survey phrases actually present in the selected source.
export function withoutSourceBounds(text:string,source:string){
  const saved=source.toLowerCase().replace(/\s+/g,' ');
  return text.split(/(?<=[.!?;])\s+/).map(sentence=>{
    if(!/^(?:the )?(?:cited|published|earlier) (?:analysis|study|survey|paper)\b/i.test(sentence)||
      /\b(?:local|our|simulated|current|here|whereas|but)\b/i.test(sentence))return sentence;
    return sentence.replace(/\b(?:aged \d{1,3} to \d{1,3}|(?:19|20)\d\d (?:[A-Za-z]+ ){1,7}survey)\b/gi,
      phrase=>(' '+saved.replace(/[^\w]+/g,' ')+' ').includes(' '+phrase.toLowerCase()+' ')?'':phrase);
  }).join(' ');
}

export function reasoningIssue(text:string, majority:string|undefined, discussion:boolean, comparison='') {
  // A question about knowledge can itself contain a causal proposition. Exempt
  // only its verb in an explicitly attributed, verbatim matching construct.
  const scoped=discussion&&comparison?text.replace(
    /(?:^|(?<=[.!?]))\s*(?:the |a )?(?:cited|published|earlier) study measured (awareness that (?:[a-z-]+ ){1,5}causes? [a-z-]+(?: [a-z-]+){0,3}?)(?= among\b|[.,])/gi,
    (sentence,construct:string)=>!/\b(?:our|simulated|local|current)\b/i.test(construct)&&
      (' '+comparison.toLowerCase()+' ').includes(' '+construct.toLowerCase()+' ')?sentence.replace(/\bcauses?\b/i,''):sentence
  ):text;
  if(causalClaim(scoped)) return 'Describe the result without claiming cause and effect.';
  for(const sentence of text.split(/[.!?;]/)){
    const claim=sentence.replace(/\b(?:not|never|no|without) (?:a |the )?majority\b/gi,'');
    if(!/\b(?:majority|most (?:of )?(?:the )?(?:students|trainees|participants|respondents|nurses|people|responses|answers)|more than half|over half)\b/i.test(claim))continue;
    // Only an explicitly attributed, matching comparison is outside the local denominator.
    const quoted=claim.match(/\b(?:just )?(?:over|more than) half\b/i);
    if(discussion&&quoted&&/^\s*(?:the )?(?:cited|published|comparison|earlier) (?:study|paper|survey)\b/i.test(claim)
       && !/\b(?:local|our|these|here|simulated|current|whereas|unlike|but|not|never|didn't)\b/i.test(claim)
       && !/\b(?:majority|most)\b/i.test(claim)){
      const parts=claim.trim().toLowerCase().split(/,\s+while\s+/);
      const source=comparison.toLowerCase().split(/,\s+while\s+/);
      if(parts.length===2&&source.length===2&&!/\bhalf\b/.test(parts[0])){
        const published=source[1].replace(/\s*\([^()]*\d{4}[a-z]?\)\.?\s*$/,'').replace(/\.$/,'').trim();
        // An already named topic can be elided in the second clause.
        const shortened=published.replace(/\b(?:about|of) ([\p{L}]+) (?=was |were )/u,
          (qualifier,topic)=>parts[0].split(/\W+/).includes(topic)?'':qualifier);
        if(parts[1]===published||parts[1]===shortened)continue;
      }
    }
    if(!majority) return 'No single response exceeds half of the valid answers. Describe the distribution instead.';
    const normalise=(s:string)=>' '+s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' ';
    if(!normalise(claim).includes(normalise(majority))) return 'Name the response with more than half of valid answers: '+majority+'.';
  }
  // A linked literature sentence does not establish equivalent measures or scales.
  if(discussion && /\b(?:higher|lower|greater than|less than|more (?:frequent(?:ly)? |common )?than|better than|worse than|exceed(?:ed|s)?|outperform(?:ed|s)?)\b/i.test(
    text.replace(/\bcannot (?:tell|determine|establish) which (?:rate|value|result) was (?:higher|lower)\b/gi,'')
      .replace(/\b(?:(?:more|less|greater) than|exceed(?:ed|s)?) half\b/gi,'')))
    return 'Compare the findings in words without ranking them. The measures and response scales have not been verified as equivalent.';
  return '';
}
