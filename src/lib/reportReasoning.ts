// Remove only the limitation, not later claims in the same sentence.
export function causalClaim(value:string) {
  const remaining = value
    .replace(/\b(?:cannot|can not|could not|does not|did not|do not|will not|unable to|can['’]t)\s+(?:establish|prove|infer|demonstrate|determine|show|identify|explain)\s+(?:actual (?:hand hygiene )?behaviou?r or )?(?:(?:a|the|its|any) )?(?:causes?|causation|causal (?:effects?|relationships?|links?))\b/gi, '')
    .replace(/\b(?:association|correlation)\s*,?\s*(?:is\s+|does\s+)?not\s+(?:imply\s+)?causation\b/gi, '');
  return /\b(?:causes?|caused|causation|causal (?:effects?|relationships?|links?))\b/i.test(remaining);
}

export function majorityLabel(valid:number, rows:{frequency:number;label:string}[]) {
  return rows.find(row=>row.frequency*2>valid)?.label;
}

export function reasoningIssue(text:string, majority:string|undefined, discussion:boolean) {
  if(causalClaim(text)) return 'Describe the result without claiming cause and effect.';
  for(const sentence of text.split(/[.!?;]/)){
    const claim=sentence.replace(/\b(?:not|never|no|without) (?:a |the )?majority\b/gi,'');
    if(!/\b(?:majority|most (?:of )?(?:the )?(?:students|trainees|participants|respondents|nurses|people|responses|answers)|more than half|over half)\b/i.test(claim))continue;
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
