import { ugandaVoice } from './ugandaSectionGuide';

// Typical ranges are descriptive, not marking criteria. See docs/regional-writing.md.
export const previews: Record<string, { words?:string; chars?:string; task:string; check:string }> = {
  chapter1: {
    words:'24-33', chars:'176-231',
    task:'Preview the background, problem, purpose, specific objectives, research questions, justification, significance and scope, in that order.',
    check:'Does this introduce the chapter rather than summarise the proposed study?'
  },
  chapter2: {
    task:'Start with an overview of the outcome being studied in the relevant population. Explain what other scholars found about it, with the actual authors and years. Briefly name the review themes in the order of the saved objectives. Keep the opening short and use plain language. Keep within half a page.',
    check:'Have you introduced the outcome and accurately reported what the cited studies found within half a page?'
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
  if (key==='chapter2') return 'Use plain Ugandan academic English with British spelling. '+p.task+
    ' Use the space needed to explain the outcome clearly. There is no minimum length. Do not pad the text. Keep the published setting and group accurate. Leave detailed comparisons and gaps for 2.1. Do not list databases or give a dictionary definition.';
  return 'One paragraph in plain Ugandan academic English, with British spelling. '+p.task+
    ' Typical length: '+p.words+' words (about '+p.chars+' characters including spaces). These are guides, not quotas. Prioritise required content.'+
    ' Use a direct chapter opening such as "This chapter presents" or a natural equivalent. No statistics except the analysed sample in Chapter Four. No editorial instructions, inflated claims or repeated headings.';

}

export const firstPreview = '<p>This chapter presents the background to the study, statement of the problem, purpose of the study, specific objectives, research questions, justification, significance and scope of the study.</p>';

export function methodsPreview(report:boolean) {
  return '<p>This chapter describes the study design, setting, study population, sample size, sampling procedure and eligibility criteria. It outlines the study variables, instruments and methods '+(report?'used':'to be used')+' to collect, manage, analyse and present the data. It also covers quality control, ethical considerations, study limitations and dissemination of findings.</p>';
}

const styles: Record<string,string> = {
  titlePage:'Follow the title page example. Give the approved title, By, candidate name, HTIN, correct proposal or report submission statement, programme and Board, then month and year. No supervisor details.',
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
  researchQuestions:'Write one answerable question per specific objective, in order. Use What is, What are or the question form that matches the objective, group and time. Do not generate an extra general question. If already supplied, keep a labelled general question separate from the specific list.',
  significance:'Name each relevant beneficiary and a concrete use of the findings. Do not promise improvements or assume a national benefit.',
  scope:'Use three short paragraphs in this order. Start each with its label: Content scope: what is studied and among whom. Geographical scope: site and district. Time scope: planned period in a proposal or actual period in a report. Keep a separate data collection period distinct. Never infer dates from the submission date.',
  body:'Compare evidence only for the approved objectives. Use numbered 2.1.1 onwards subheadings in specific objective order. Start with what is known, compare settings, measurements, study designs and denominators, then explain agreement or differences and the unresolved local question for each objective. Distinguish observations from self-reports. Use only the supplied evidence. In reports separate the original plan from the work actually done; never convert planned activity into a claim of completion.',
  inclusionExclusion:'Separate who qualifies from additional exclusions among otherwise eligible people. Keep consent distinct and do not invent medical exclusions.',
  studyVariables:'Use one row per specific objective in the same order. Name the variable or theme and how it will be assessed with the approved tool. Describe common outcomes and their measurements once below the table. Do not add separate rows for indicators, unrelated demographics or unconfirmed measures.',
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
  background:'Introduce the actual issue affecting the study group. Use only relevant evidence as you move from global evidence to Africa, East Africa, Uganda, the district and the facility where reliable information exists. Do not give a facility a national rate.',
  statementOfProblem:'Start with what should happen, then what is happening, the evidence of its extent, what is still unknown locally and why it matters. Do not repeat the background or invent observations from the ward.',
  generalObjective:'Use one short sentence. Start with To assess, To determine, To establish or another verb appropriate to the study. Name the outcome, participants and location. The median in the sampled reports was 22 words.',
  justification:'Explain the reason for this study in this place and at this time. State what the available evidence leaves unanswered. Keep the uses of the findings for significance.',
  studyDesign:'For a new one-visit field survey use a cross-sectional design. Name the approach and justify it in two or three sentences. Timing and closed questions are both quantitative, not mixed methods. Compare groups without claiming cause. Never change an approved design or recast secondary data or completed work.',
  studySetting:'Name the approved site in the first sentence. Use The study will be conducted at for a proposal or The study was conducted at for completed work, where appropriate. Give the district, relevant service and why the site was chosen. Omit unsupported local statistics.',
  studyPopulation:'A natural opening is The study population. Identify the group and where it can be reached. Keep the sample size calculation in its own section. The sample median was 27 words.',
  sampleSize:'Start with how the sample size is determined. Show the formula where applicable, define symbols, give the source of the assumptions, substitute values and state the final number. Distinguish planned sample from responses. Respect census and qualitative alternatives. Do not assume a formula or response rate.',
  samplingMethod:'Name and justify the confirmed method and describe the steps and stopping point. For systematic sampling give the ordered arrivals, interval based on expected eligible numbers divided by target, random start and every kth eligible person. For simple random sampling describe the complete list, numbering and draw without replacement. For stratified sampling explain allocation and selection within each group. Never invent counts, a list or a random draw. Keep refusals separate.',
  dataCollection:'After the relevant permission, explain who approaches the eligible participants, obtains consent, administers the tool and checks the responses. Match this sequence to the actual procedure.',
  dataManagement:'Describe what happens to completed tools, then checking, coding, entry, storage and analysis by objective as applicable. Use software names only if confirmed.',
  ethicalConsiderations:'Separate permissions, voluntary consent, privacy and protection of records. Use future tense for permissions still to be sought. A sample approval is never evidence of approval here.',
  limitations:'Give the actual or expected constraint, its effect on the study and the step taken or planned to reduce it, then what remains uncertain. Do not add generic financial problems.',
  recommendations:'Begin with the person or group able to act. Give at least one action per objective, how and when, linked to the finding. Use the responsible facility or team where appropriate. Do not default to the Ministry of Health.',
  conclusions:'Use direct wording such as The study found that. Answer each objective in order from the actual results. Avoid new figures, advice, national generalisations and causal overstatement.'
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
  return [ugandaVoice, 'Write in direct Ugandan academic English with British spelling. Do not pad to sample lengths. Retain existing simulation labels without adding fictitious ones. Write the manuscript itself, not comments on prompts or supplied notes. Preserve who observed whom and who provided each measurement.',
    styles[component],regionalHint(component)].filter(Boolean).join(' ');
}

export function previewAdvice(key:string, text:string) {
  const body=text.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
  if (!body || !previews[key]) return [];
  const notes:string[]=[];
  if (key==='chapter1' && (!/background/i.test(body) || !/problem/i.test(body) || !/objective/i.test(body)))
    notes.push('Introduce Chapter One, not the whole study. '+previews[key].task);
  if (key==='chapter2' && (!/\b(?:19|20)\d{2}[a-z]?\b/.test(body) || /\b(?:google scholar|pubmed|databases?)\b/i.test(body)))
    notes.push(previews[key].check);
  if (key==='chapter3' && (!/design|approach/i.test(body) || !/sampl|population|participants/i.test(body) || !/analys|analyz/i.test(body)))
    notes.push(previews[key].task);
  if (key==='chapter4' && !/\b\d+\b/.test(body)) notes.push(previews[key].task);
  if (key==='chapter5' && (!/discuss|compar/i.test(body) || !/recommend|conclu/i.test(body))) notes.push(previews[key].task);
  return notes;
}
