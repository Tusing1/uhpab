// These are checks on a plan, not substitute field data or additional rubric marks.
export const timedVisit = (text:string) =>
  /\b(?:outpatients?|OPD|clinic visits?)\b/i.test(text) && /\b(?:wait(?:ing)? times?|timed visits?|arrival times?)\b/i.test(text);

export function proposalAdvice(section:string,fields:string[],context:string) {
  const advice:string[]=[];
  const forFields=(ids:string,rule:string)=>{
    if(fields.some(id=>ids.split(' ').includes(id))) advice.push(rule);
  };
  if(section==='chapter1') {
    forFields('background statementOfProblem justification','Start with wider evidence, then African, Ugandan and local context, not a hypothetical patient. Use magnitude for the actual outcome with its population and denominator. Explain the practical consequence and local gap. Never borrow a local rate or invent a reason for urgency.');
    forFields('specificObjectives researchQuestions scope','Keep the registered title. Match questions to objectives in order, use measurable associations rather than causal promises and align the stated period with the work plan.');
  }
  if(section==='chapter2') forFields('body','Distinguish direct measures from proxies. Compare conflicting findings and methods, then explain what is still unknown at the proposed site.');
  if(section==='chapter3'){
    forFields('studyDesign','Write 45 to 52 words. Do not repeat age or place. Name the design, why it fits, and its limits on causal interpretation.');
    forFields('studyVariables researchInstruments','Preserve each indicator source. Never add record review or use clinical records for an interview response.');
    forFields('studySetting studyPopulation','Distinguish documented location from proposed access. Do not presume access to records or adequate attendance.');
    forFields('sampleSize samplingMethod','Separate required completions from invitations. For proportional non-response divide the completion target by the response fraction and round invitations up. Reconcile allocations with the total. For systematic sampling specify the eligible frame, random start, interval, session allocation, handling repeat visits, refusals and shortfalls. Do not replace refusals by convenience.');
    forFields('studyVariables researchInstruments dataPresentation','Only include indicators mapped to an objective. Keep distinct outcomes separate. Give valid denominators, missing and uncertain codes, zero denominator and sparse subgroup handling. Do not invent scoring cutoffs.');
    forFields('qualityControl dataManagement dataCollection ethicalConsiderations limitations','Address permission before pretesting, checks on translations and measurements, staff access, private consent, withdrawal by code and retention. Explain residual bias and its likely direction. Do not invent contact details.');
  }
  if(section==='appendices'){
    forFields('workPlan budget','Schedule clearance before pilot and recruitment. Cost all form pages, consent copies, logs, staffing and translation where applicable. Identify in-kind support and distinguish estimates from quotations.');
    forFields('tools informationSheets ethicalRequirements','Separate empty data tools from signed consent. Explain record access and withdrawal limits. Leave unconfirmed contacts and signatures blank.');
  }
  if(advice.length && timedVisit(context)) {
    advice.push('Distinguish time to consultation from total visit duration, and specific patient experiences from general satisfaction.');
    if(section==='chapter3'||section==='appendices')
      advice.push('For linked timing and exit interviews separate observation, interview and session records. Use codes, no names. Clarify missed positions versus refusals. Address pretest re-enrolment, clock checks and simultaneous arrivals; never guess an uncertain match. Separate early departures and invalid pairs from valid waits. Use median and interquartile range for skewed waits. Keep experience questions on the interview only. Follow the protocol; do not add unsupplied indicators.');
  }
  return advice.join(' ');
}

export function recruitmentChecks(size:string,sampling:string){
  const warnings:string[]=[];
  const total=Number(/(\d+)\s+(?:invitations|people to invite)\b/i.exec(size)?.[1] ??
    /\binvite\s+(\d+)\b/i.exec(size)?.[1]);
  if(!total)return warnings;
  const completed=Number(/(\d+)\s+(?:completed interviews|(?:valid|completed) responses|completions)\b/i.exec(size)?.[1]);
  const rate=Number(/(\d+(?:\.\d+)?)\s*%\s*(?:(?:for|expected)\s+)?non[- ]?response/i.exec(size)?.[1]);
  if(completed && rate>0 && rate<100){
    const required=Math.ceil(completed*100/(100-rate)-1e-9);
    if(required!==total)warnings.push('Check the recruitment target: '+completed+' completions at '+rate+'% non-response need '+required+' invitations, not '+total+'.');
  }
  const schedule=sampling.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+weeks\b/gi,
    (_,number:string)=>'zero one two three four five six seven eight nine ten eleven twelve'.split(' ').indexOf(number.toLowerCase())+' weeks')
    .replace(/\bfor (\d+) weeks\.\s+Each week,\s+(\d+) invitations\b/i,'$2 invitations per week for $1 weeks');
  const split=/(\d+)\s+invitations\s+(?:per|each)\s+(week|day|session)\s+(?:for|over)\s+(\d+)\s+(weeks|days|sessions)\b/i.exec(schedule);
  if(split && split[2].toLowerCase()+'s'===split[4].toLowerCase() && +split[1]*+split[3]!==total)
    warnings.push('The allocation totals '+(+split[1]*+split[3])+' invitations. Reconcile it with the planned '+total+'.');
  return warnings;
}
