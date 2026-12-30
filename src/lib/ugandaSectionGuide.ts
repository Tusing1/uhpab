// Printed folios in the bundled August 2025 UHPAB Research Guidelines.
// The scan starts with fourteen pages before the Arabic numbering.
type PageRule = readonly [start: number, end: number, instruction: string];
const rules: Record<string, Record<string, PageRule>> = {
  preliminaryPages: {
    titlePage: [27,27,'Follow the example in order. Give the approved title, By, candidate name, HTIN, submission statement with the correct award and Board, then month and year.'],
    declaration: [29,29,'Identify the candidate and study. Declare originality and previous non-submission. Leave signature and date blank for the candidate.'],
    approval: [29,29,'Provide for approval by both the supervisor and the principal.'],
    dedication: [28,29,'In the report, name those to whom the work is dedicated. Keep acknowledgements separate.'],
    acknowledgement: [29,30,'In the report, acknowledge those who contributed to the research.'],
    tableOfContents: [30,31,'List actual headings to the left and page numbers to the right. Include the preliminary pages in Roman numerals.'],
    listOfTables: [31,31,'List the actual numbered tables, figures and pictures by their titles.'],
    definitions: [31,31,'Explain how the main concepts and variables are used in this particular study.'],
    acronyms: [31,31,'Put abbreviations in alphabetical order, in bold capitals, with each meaning written in full.'],
    abstract: [32,34,'A report abstract covers the problem and purpose, methods, findings by objective, conclusions, recommendations and implications for practice. Keep to one page and 300 words at most.'],
  },
  chapter1: {
    introduction: [34,34,'Summarise Chapter One in a single paragraph.'],
    background: [35,35,'Explain the problem from the global to the local level with a few relevant references. Stay within two pages.'],
    statementOfProblem: [35,36,'In about half a page, move from expected practice to the actual situation, magnitude, evidence gap and consequences.'],
    researchObjectives: [36,37,'Separate the broad aim from the specific objectives.'],
    generalObjective: [36,37,'State one aim covering the variables, study population and area.'],
    specificObjectives: [37,37,'Give two or three SMART objectives with action verbs that follow the general objective.'],
    researchQuestions: [37,37,'Match the questions to the specific objectives. A general question, if used, comes from the broad aim.'],
    justification: [38,38,'Give the reasons for choosing this study.'],
    significance: [38,38,'Identify who can use the findings and how they may benefit.'],
    scope: [38,38,'Set out the limits of the study in terms of content, geographical area and time.'],
  },
  chapter2: {
    introduction: [40,40,'Start with the outcome being studied and briefly say what other scholars have reported about it. Keep within half a page.'],
    body: [40,41,'Organise studies under the specific objectives. Compare findings and end with a summary and gaps. The completed body needs at least five pages and 20 APA 7 in-text citations.'],
  },
  chapter3: {
    introduction: [41,41,'Summarise the methods chapter in one paragraph.'],
    studyDesign: [42,42,'Name the design and justify the choice. Distinguish the design from the qualitative or quantitative approach.'],
    studySetting: [42,42,'Describe the study area and explain why it was chosen.'],
    studyPopulation: [42,42,'Identify the population from which the sample is drawn.'],
    sampleSize: [42,42,'Show how the sample size was determined and justify the method.'],
    samplingMethod: [42,43,'Name and justify the sampling method, then describe how participants are selected.'],
    inclusionExclusion: [43,43,'Separate the conditions for eligibility from reasons for excluding an otherwise eligible participant.'],
    studyVariables: [43,43,'Identify the dependent and independent variables and how each is measured. A table is preferred. Include only variables linked to the specific objectives.'],
    researchInstruments: [43,43,'Describe the actual tools for collecting data.'],
    dataCollection: [43,44,'Explain the steps used to obtain data from participants with those tools.'],
    dataManagement: [44,44,'Explain how data are managed and which analysis methods are used.'],
    dataPresentation: [44,44,'Specify how the findings will be presented, for example in tables, charts or text.'],
    qualityControl: [44,45,'Describe the steps taken to ensure validity and reliability.'],
    ethicalConsiderations: [45,45,'Describe the ethical safeguards for participants and the integrity of the study.'],
    limitations: [45,45,'Explain constraints on sampling, methods or findings and how they are addressed.'],
    dissemination: [46,46,'Identify who receives the findings and how they are shared.'],
  },
  chapter4: {
    introduction: [48,48,'State the actual sample size and how the data are presented.'],
    demographicCharacteristics: [46,48,'Combine demographic characteristics in one frequency and percentage table and describe the main observations below it.'],
    objectiveFindings: [48,49,'Present results in objective order. Use at most two tables or figures per objective with the key findings in words. Leave discussion for Chapter Five.'],
  },
  chapter5: {
    introduction: [49,51,'Introduce the discussion, recommendations, conclusions and implications for practice in that order.'],
    discussionOfFindings: [49,50,'Interpret findings by objective, compare them with cited studies and give your explanation.'],
    recommendations: [50,50,'For each objective give at least one action based on a finding. Say who should do what, how and when.'],
    conclusions: [50,51,'Answer the questions or objectives from the results in about half a page.'],
    implicationsToNursingPractice: [51,51,'Explain how the findings matter for health professional practice.'],
  },
  references: {
    content: [51,57,'Use APA 7. Match the reference list to the works cited in the text. The completed manuscript needs at least 20 references.'],
  },
  appendices: {
    tools: [57,57,'Include the study’s data collection tools.'],
    ethicalRequirements: [57,57,'Include relevant consent forms, approval letters and introductory letters.'],
    maps: [57,57,'Include maps for the study area.'],
    pictures: [57,57,'Include relevant study pictures.'],
    informationSheets: [57,57,'Include the information sheets used for this study.'],
    similarityReport: [57,57,'Include the similarity index report for the report manuscript.'],
    budget: [57,57,'Include the proposed budget in the proposal.'],
    workPlan: [57,57,'Include the work plan in the proposal.'],
  },
};

export function ugandaGuide(section: string, component: string) {
  const row = rules[section]?.[component];
  if (!row) return undefined;
  const [start, end, instruction] = row;
  const label = start === end ? 'UHPAB p. ' + start : 'UHPAB pp. ' + start + '–' + end;
  return { label, instruction, href: '/uhpab-research-guidelines.pdf#page=' + (start + 14) };
}

export const ugandaProse = [
  'Use simple English familiar to Ugandan diploma students, short direct sentences and British spelling. Prefer use to utilise, before to prior to, and start to commence. Say who will do what. Avoid inflated claims, vague filler and unsupported claims about local services or the wider literature.',
  'Retain the named population, health facility, village, sub-county or district exactly as provided. Never add a location, local statistic, permission, date or programme from an example.',
  'Use the terminology of the student’s own programme. Use health centre, labour, programme and analyse in ordinary prose. Preserve proper names, official titles, quotations and references.',
  'Avoid vague claims that unnamed experts agree. Avoid typically, complex, multifaceted, delve into, pivotal, underscores, in today’s world and other filler. Name the action or reason. Keep a technical term or approved research title intact.',
  'Cite international studies where relevant, attributing each to its actual setting. Do not transfer their findings to Uganda.',
].join(' ');

export const ugandaVoice = 'Write for a nursing or midwifery diploma student in Uganda. Follow the confirmed course. ' + ugandaProse;

export function sectionInstruction(section: string, component: string) {
  const source = ugandaGuide(section, component);
  return source ? source.label + '. ' + source.instruction +
    ' This rule takes priority over samples and practice marking notes. Do not print the rule or page number in the manuscript.' : '';
}

// Apply house style only to new prose. Preserve terms in titles, participant
// quotations, names and technical expressions. Never edit the user's text.
export function localWordingAdvice(section: string, component: string, text: string, title = '', current = '') {
  if (!/^chapter[1-5]$/.test(section) && component !== 'abstract') return [];
  const prose = text.replace(/“[^”]*”|"[^"]*"/g,'')
    .replace(/\b(?:complex (?:intervention|sample|survey|design|trauma|regional pain|partial|care|case|fracture|chronic|condition|disorder|medical|health|emergenc)\w*|(?:QRS|hospital|health centre|immune|tuberculosis|symptom|protein|disease|medical|vitamin B) complex)\b/gi,'');
  const flagged = prose.match(/\b(?:typically|complex|multifaceted|delv(?:e|es|ing) into|pivotal role|underscores? the (?:need|importance)|ever[- ]evolving (?:field|landscape)|a testament to|it is (?:important|worth) (?:to note|noting) that)\b/gi) || [];
  const preserved = (title+' '+current).toLowerCase();
  const item = flagged.find(word=>!preserved.includes(word.toLowerCase()));
  return item ? ['Replace “'+item+'” with the specific action, observation or reason in this study. Keep necessary technical terms.'] : [];
}

export function checkLocalWording(section: string, component: string, text: string, title = '', current = '') {
  const problem = localWordingAdvice(section,component,text,title,current)[0];
  if (problem) throw new Error('The suggested draft used general wording. '+problem+' Your previous text is unchanged.');
}
