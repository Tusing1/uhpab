// Typical ranges are descriptive, not marking criteria. See docs/regional-writing.md.
export const previews: Record<string, { words:string; chars:string; task:string; check:string }> = {
  chapter1: {
    words:'24-33', chars:'176-231',
    task:'Preview the background, problem, purpose, specific objectives, research questions, justification, significance and scope, in that order.',
    check:'Does this introduce the chapter rather than summarise the proposed study?'
  },
  chapter2: {
    words:'34-53', chars:'236-385',
    task:'Begin with the actual outcome studied. Explain what it means and what the cited authors found, then introduce the review themes in objective order. Keep within half a page.',
    check:'Does the first sentence explain the outcome rather than list databases or describe the chapter?'
  },
  chapter3: {
    words:'45-57', chars:'354-436',
    task:'Outline the design, setting, population, sample size, sampling and eligibility, then variables, tools, collection, analysis, presentation, quality, ethics, limitations and dissemination.',
    check:'Does the paragraph follow the methods sections, without repeating Chapter One or detailing the procedures?'
  },
  chapter4: {
    words:'30-58', chars:'198-396',
    task:'Give the number actually analysed, how findings are presented and the order of the specific objectives. Never substitute planned enrolment or add up question totals.',
    check:'Is the analysed sample size supported by the results, and are the named tables or graphs actually present?'
  },
  chapter5: {
    words:'23-47', chars:'163-335',
    task:'Introduce the discussion by objective, comparison with the literature, recommendations, conclusions and implications for professional practice.',
    check:'Does the overview follow Chapter Five without adding new results?'
  },
};

export function previewPrompt(key:string) {
  const p=previews[key];
  return 'One paragraph in plain Ugandan academic English, with British spelling. '+p.task+
    ' Typical length: '+p.words+' words (about '+p.chars+' characters including spaces). These are guides, not quotas. Prioritise required content.'+
    (key==='chapter2' ? ' Cite only supplied sources. Do not invent a definition or supporting evidence.' :
    ' Use a direct chapter opening such as "This chapter presents" or a natural equivalent. No statistics except the analysed sample in Chapter Four. No editorial instructions, inflated claims or repeated headings.');
}

export const firstPreview = '<p>This chapter presents the background to the study, statement of the problem, purpose of the study, specific objectives, research questions, justification, significance and scope of the study.</p>';

export function methodsPreview(report:boolean) {
  return '<p>This chapter describes the study design, setting, study population, sample size, sampling procedure and eligibility criteria. It outlines the study variables, instruments and methods '+(report?'used':'to be used')+' to collect, manage, analyse and present the data. It also covers quality control, ethical considerations, study limitations and dissemination of findings.</p>';
}

const styles: Record<string,string> = {
  titlePage:'Use the approved title, candidate and school identifiers, submission statement and date. No supervisor details.',
  declaration:'Use the school declaration of originality and non-submission, with the exact title and candidate name. Leave signature and date for the candidate.',
  approval:'Provide separate supervisor and principal sign-off spaces. Leave unconfirmed names, dates and signatures blank.',
  dedication:'Use a brief personal dedication to the people named by the student. Do not invent relationships or contributions.',
  acknowledgement:'Thank only confirmed contributors for their specific assistance. Keep participant identities private.',
  tableOfContents:'Match the final headings in order. Left-align content and right-align the page numbers. Check pagination after export.',
  listOfTables:'Match each actual table, figure and picture by number, caption and final page.',
  acronyms:'List only abbreviations used, alphabetically. Bold each uppercase abbreviation before the colon and give its full meaning.',
  definitions:'Define the main terms as measured or applied in this study, including any stated scale and recall period. Do not use dictionary definitions alone.',
  abstract:'Give background and purpose, design, setting, sample size, collection methods and tools, key results for each objective, conclusions, recommendations naming implementers and practice implications. Use only recorded figures and keep simulation disclosures.',
  researchObjectives:'Introduce the general and specific objectives without duplicating the lists.',
  specificObjectives:'Use two or three distinct SMART objectives. Begin each with To and a measurable verb. Retain the approved group, place and study period.',
  researchQuestions:'Write one answerable question per specific objective, in order. Do not generate an extra general question. If already supplied, keep a labelled general question separate from the specific list.',
  significance:'Name each relevant beneficiary and a concrete use of the findings. Do not promise improvements or assume a national benefit.',
  scope:'Use three short paragraphs in this order. Start each with its label: Content scope: what is studied and among whom. Geographical scope: site and district. Time scope: planned period in a proposal or actual period in a report. Keep a separate data collection period distinct. Never infer dates from the submission date.',
  body:'Compare evidence only for the approved objectives. Use numbered 2.1.1 onwards subheadings in specific objective order. Start with what is known, compare settings, measurements, study designs and denominators, then explain agreement or differences and the unresolved local question for each objective. Distinguish observations from self-reports. Use only the supplied evidence. In reports separate the original plan from the work actually done; never convert planned activity into a claim of completion.',
  inclusionExclusion:'Separate who qualifies from additional exclusions among otherwise eligible people. Keep consent distinct and do not invent medical exclusions.',
  studyVariables:'Map each objective to a variable or qualitative theme, its measurement and tool item. Prefer a table for multiple measures. Do not invent independent variables.',
  researchInstruments:'Name the instrument and describe sections, response options and how each objective is covered. Put the full unfilled tool in the appendix.',
  dataPresentation:'Match each objective to an appropriate table, chart or narrative. State how valid denominators and missing answers are handled.',
  qualityControl:'Explain how validity and reliability or qualitative trustworthiness are addressed. Do not assume a pretest took place.',
  dissemination:'Name the confirmed recipients and how findings will reach each. Distinguish planned sharing from completed delivery.',
  demographicCharacteristics:'Combine recorded characteristics in one table with category, frequency and percentage. Account for missing data. Omit redundant total rows when all responses are complete. Highlight key values below; use majority only above 50%.',
  objectiveFindings:'Number each display or standalone narrative under the matching objective, in order. Give a short narrative below each display, showing the relevant counts and denominators. Use narrative for additional findings and leave comparisons to Chapter Five.',
  discussionOfFindings:'For each objective, start with the finding, compare it with cited Chapter Two evidence and explain agreement or differences and give the researcher’s interpretation. Separate possible explanations from proven causes.',
  implicationsToNursingPractice:'Relate the findings to a feasible change in professional practice. Distinguish possible benefits from outcomes actually measured.',
  content:'Match each in-text citation to one readable reference. Use only cited works, alphabetise by author and retain verified DOI or source links.',
  tools:'Supply unfilled instruments with instructions, numbered items, response choices and skip directions where applicable. Keep the scoring key separate.',
  ethicalRequirements:'Include the applicable consent form and genuine school, introductory and approval letters. Do not generate issued permissions or signatures.',
  maps:'Label the study location and give the source. Do not fabricate a map.',
  pictures:'Use relevant authorised images with captions and source details. Protect identities.',
  informationSheets:'Explain purpose, procedures, time, risks, benefits, confidentiality, voluntary participation, withdrawal and confirmed contacts in plain language.',
  budget:'Itemise activities, quantities, unit costs and subtotals in one currency. Check the total and justify each expense.',
  workPlan:'Show activities against dated periods in a Gantt table. Place permissions before fieldwork and analysis before dissemination.',
  similarityReport:'Attach one genuine report for this manuscript. Do not invent a score or substitute a local estimate.',
  background:'Introduce the issue itself, then move from global evidence to Africa, East Africa, Uganda and the local setting where supported. Distinguish local evidence from national estimates.',
  statementOfProblem:'State the expected situation, actual situation, supported magnitude, consequences, what previous studies leave unanswered and the precise local question. Do not repeat the background.',
  generalObjective:'Start with To assess, To determine or another measurable verb fitting the approved topic.',
  justification:'Explain why this study is needed here and now. Do not repeat the beneficiaries section.',
  studyDesign:'Name the design in the opening sentence. Follow with why it answers these objectives in this setting, not a textbook definition.',
  studySetting:'Lead with the site, district and relevant service. Explain why the site fits the study. Omit tourism and unsupported population statistics.',
  studyPopulation:'Name the study population directly, then the accessible group. Keep sampling steps separate.',
  sampleSize:'Give the basis for the size, inputs, working and final number in sequence. Distinguish planned sample from responses. Respect census and qualitative alternatives.',
  samplingMethod:'Name the sampling method and explain why it suits the study. Describe the selection frame and steps in order. Do not assume random selection.',
  dataCollection:'Follow the actual sequence from permission and consent to administering and checking the tool.',
  dataManagement:'Start with the completed tools or records. Describe checking, coding, secure storage and analysis by objective. Name software only if confirmed.',
  ethicalConsiderations:'Separate institutional permission, individual consent and confidentiality. Never infer an approval or a signed letter.',
  limitations:'Name each constraint, how it was addressed or will be addressed and what remains uncertain.',
  recommendations:'Give at least one recommendation per objective. Link each to a finding and specify who should act, what to do, how and when.',
  conclusions:'Answer each specific objective in order without new results, national generalisations or causal overstatement.'
};

// Observed middle halves for prose only. Do not grade, truncate or pad to these bands.
const prose:Record<string,[string,string]> = {
  dedication:['28-57','170-354'], acknowledgement:['88-150','552-972'],
  significance:['111-172','751-1183'], inclusionExclusion:['42-64','268-402'],
  studyVariables:['23-66','171-465'], researchInstruments:['36-70','266-504'],
  dataCollection:['64-119','445-815'], dataManagement:['41-84','269-571'],
  qualityControl:['42-90','289-640'], dissemination:['42-65','280-429'],
  discussionOfFindings:['808-1441','5365-9859'], recommendations:['87-163','644-1186'],
  conclusions:['77-141','531-1055'], implicationsToNursingPractice:['55-105','389-783']
};
const guidance:Record<string,string> = {
  titlePage:'Unnumbered title page', declaration:'Candidate signature and date', approval:'Supervisor and principal',
  tableOfContents:'Final headings and page numbers', listOfTables:'Number, caption and page',
  definitions:'One operational definition per key term', acronyms:'Alphabetical, with bold abbreviations',
  abstract:'Up to 300 words, one single-spaced page, no citations',
  background:'At most two pages', statementOfProblem:'About half a page', generalObjective:'One measurable aim',
  specificObjectives:'2-3 SMART objectives', researchQuestions:'One question per specific objective',
  justification:'Local need and timing', scope:'Content scope, geographical scope, then time scope',
  body:'At least five pages and 20 in-text citations. Check the rendered chapter.',
  studyDesign:'Typical: 54 words (361 characters)', studySetting:'Typical: 114 words (766 characters)',
  studyPopulation:'Typical: 27 words (171 characters)', sampleSize:'Calculation or design-specific justification',
  samplingMethod:'Typical: 88 words (533 characters)', dataPresentation:'One presentation plan per objective',
  ethicalConsiderations:'Typical: 96 words (658 characters)', limitations:'Typical: 74 words (503 characters)',
  demographicCharacteristics:'One combined table and a short narrative', objectiveFindings:'At most two tables or figures combined per objective',
  conclusions:'About half a page', content:'At least 20 cited references in APA 7 format',
  tools:'Unfilled instruments in order of use', ethicalRequirements:'Consent and applicable permissions',
  maps:'Label and source', pictures:'Caption and provenance', informationSheets:'Plain participant language',
  workPlan:'Dated activities', budget:'Quantity, unit cost, subtotal and total', similarityReport:'One genuine similarity report'
};

export function regionalHint(component:string) {
  const band=prose[component];
  return [guidance[component],band && 'Typical: '+band[0]+' words ('+band[1]+' characters)'].filter(Boolean).join(' · ');
}

export function regionalStyle(component:string) {
  return ['Write in direct Ugandan academic English with British spelling. Do not pad to sample lengths. Retain existing simulation labels without adding fictitious ones. Write the manuscript itself, not comments on prompts or supplied notes. Preserve who observed whom and who provided each measurement.',
    styles[component],regionalHint(component)].filter(Boolean).join(' ');
}

export function previewAdvice(key:string, text:string) {
  const body=text.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
  if (!body || !previews[key]) return [];
  const notes:string[]=[];
  if (key==='chapter1' && (!/background/i.test(body) || !/problem/i.test(body) || !/objective/i.test(body)))
    notes.push('Introduce Chapter One, not the whole study. '+previews[key].task);
  if (key==='chapter2' && /^(?:this (?:chapter|section|review)|the literature review)\b/i.test(body) && !/\b(?:defined|refers to|means)\b/i.test(body))
    notes.push(previews[key].check);
  if (key==='chapter3' && (!/design|approach/i.test(body) || !/sampl|population|participants/i.test(body) || !/analys|analyz/i.test(body)))
    notes.push(previews[key].task);
  if (key==='chapter4' && !/\b\d+\b/.test(body)) notes.push(previews[key].task);
  if (key==='chapter5' && (!/discuss|compar/i.test(body) || !/recommend|conclu/i.test(body))) notes.push(previews[key].task);
  return notes;
}
