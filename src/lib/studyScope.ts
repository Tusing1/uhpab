import {extractResearchCitations} from './researchCitations';

// Only judge the order of explicit labels. Prose without headings is valid.
export function scopeAdvice(text:string) {
  const notes:string[]=[];
  const labels=[...text.matchAll(/\b(content|geographic(?:al)?|time|temporal)\s+scope\s*:/gi)];
  const order=labels.map(m=>m[1].toLowerCase().replace(/^geographic$/,'geographical').replace(/^temporal$/,'time'));
  if(labels.length && order.join(',')!=='content,geographical,time')
    notes.push('Check the suggested order: Content scope, Geographical scope, Time scope. Include each boundary once.');
  const period=order.indexOf('time');
  const start=labels[period];
  let body=start ? text.slice(start.index!+start[0].length,labels[period+1]?.index) : text;
  for(const c of extractResearchCitations(body))body=body.split(c.text).join(' ');
  if(!/\b(?:19|20)\d{2}\b|\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|a|an)[ -]+(?:days?|weeks?|months?|years?|terms?|semesters?)\b/i.test(body))
    notes.push('Check that the research period is clear. Do not use the submission date as the study period.');
  return notes;
}
