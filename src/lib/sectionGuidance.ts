import { ugandaGuide } from './ugandaSectionGuide';
import { sectionDraftBudget } from './sectionDraftBudgets';
import { previews, regionalHint } from './regionalWriting';
import { getUhpabSectionContract, sectionCitationPolicy, type UhpabWritingContext } from './uhpabWritingEngine';

type Tip = readonly [task: string, check: string];
const tips: Record<string, Record<string, Tip>> = {
  preliminaryPages: {
    titlePage: ['Check your approved title, name, HTIN, programme and submission date.', 'Does the title match your project and are your details correct?'],
    declaration: ['Review the declaration of your own work. Leave space for your signature and date.', 'Are the name and title yours, with no invented signatures or dates?'],
    approval: ['Check the approval page and leave signatures and dates for the people who approve your work.', 'Does this page reflect the approvals you actually have?'],
    dedication: ['Name the people to whom you dedicate this study.', 'Is the dedication brief and separate from your acknowledgements?'],
    acknowledgement: ['Thank the people and institutions that supported your research.', 'Have you described their contributions without identifying participants?'],
    tableOfContents: ['Check the headings and page numbers after the chapters are in place.', 'Do the entries match the final document in order and wording?'],
    listOfTables: ['List each table and figure by number, caption and final page.', 'Does each entry match a caption in the document?'],
    acronyms: ['List the abbreviations used in the study and spell out each term.', 'Is every abbreviation defined consistently at first use?'],
    definitions: ['Define key terms as you use or measure them in this study.', 'Can another reader apply each definition in the same way?'],
    abstract: ['Summarise the completed study, including its purpose, methods, main findings and recommendations.', 'Do the numbers agree with Chapter Four and the conclusions with Chapter Five?'],
  },
  chapter1: {
    introduction: ['Briefly introduce the study and outline what Chapter One covers.', 'Does this paragraph lead into the background without repeating it?'],
    background: ['Move from published evidence on the health issue to Uganda and your study setting.', 'Which local gap remains after comparing the available evidence?'],
    statementOfProblem: ['Contrast the expected situation with documented evidence of the problem and explain what remains unknown.', 'Can you trace each figure to a source and connect the gap to your objective?'],
    generalObjective: ['State the main aim in one sentence beginning with “To”. Include the population and setting.', 'Does the aim match the title without adding a new outcome?'],
    specificObjectives: ['Break the main aim into separate, measurable objectives.', 'Can you identify the data needed to answer each objective?'],
    researchQuestions: ['Turn each specific objective into a question in the same order.', 'Does each question keep the same variables, population and setting as its objective?'],
    justification: ['Explain why this study is needed in this setting now.', 'Have you shown what decision the missing evidence could inform?'],
    significance: ['Identify who could use the findings and how they could use them.', 'Have you avoided promising benefits the study cannot guarantee?'],
    scope: ['Start with Content scope (what and who), then Geographical scope (where), then Time scope (when).', 'Do those boundaries agree with the methods in Chapter Three?'],
  },
  chapter2: {
    introduction: ['Introduce the outcome you are studying, cite relevant evidence and explain how the review follows your objectives.', 'Have you named the outcome and introduced the themes in the same order as your objectives?'],
    body: ['Organise studies by objective. Compare what they found and explain the gap your study addresses.', 'For each objective, where do the studies agree or differ, and what remains unknown in your setting?'],
  },
  chapter3: {
    introduction: ['Summarise the methods in one paragraph, from study design through dissemination.', 'Does the overview follow the order of your methods sections?'],
    studyDesign: ['Name the study design and explain why it fits the research questions.', 'Can the design answer each question without overstating what it proves?'],
    studySetting: ['Describe the study location and the services or features relevant to the research.', 'Which facts explain why this setting fits the study?'],
    studyPopulation: ['Identify the wider population and the people eligible at the study site.', 'Is it clear who counts as one participant?'],
    sampleSize: ['Show the sample size method, source of each input, calculation and final target.', 'Can someone reproduce your calculation, including rounding or any adjustment?'],
    samplingMethod: ['Explain why the sampling method fits and how participants are selected.', 'Could another researcher follow the same selection steps?'],
    inclusionExclusion: ['Separate the eligibility criteria from reasons to exclude otherwise eligible people.', 'Can the criteria be applied consistently during recruitment?'],
    studyVariables: ['Name the outcome and the factors examined. Describe how each is measured.', 'Does each variable appear in your objectives and data collection tools?'],
    researchInstruments: ['Describe the tools, their sections and the information each collects.', 'Does the appendix contain the matching version of each tool?'],
    dataCollection: ['Describe recruitment, consent and data collection in the order they occur.', 'Is it clear who collects each item, when and where?'],
    dataManagement: ['Explain how records are checked, coded, stored and protected.', 'Who can access the records and how are identifiers kept separate?'],
    dataPresentation: ['Match each objective to an analysis method and a way to present the results.', 'Does each method suit the type of data collected?'],
    qualityControl: ['Explain how you check the tools and reduce errors in collected data.', 'Is each quality check tied to a specific source of error?'],
    ethicalConsiderations: ['Describe permission, informed consent, confidentiality and the right to withdraw.', 'Have you distinguished planned permissions from approvals already received?'],
    limitations: ['Identify likely sources of bias or uncertainty and explain how they are addressed.', 'Have you described what uncertainty remains?'],
    dissemination: ['State who will receive the findings and how they will be shared.', 'Can each audience receive useful information without identifying participants?'],
  },
  chapter4: {
    introduction: ['Give the actual sample size, how results are displayed and the order of objectives.', 'Do the participant totals match the records included in your analysis?'],
    demographicCharacteristics: ['Combine recorded characteristics, counts and percentages in one table, followed by a brief narrative.', 'Are the denominators clear and missing responses accounted for?'],
    objectiveFindings: ['Use at most two displays per objective, each followed by a narrative. Save discussion for Chapter Five.', 'Do the text, table totals and percentages agree for every objective?'],
  },
  chapter5: {
    introduction: ['Introduce the discussion, recommendations, conclusions and implications for professional practice, in that order.', 'Does the outline follow your actual findings by objective?'],
    discussionOfFindings: ['Compare your results with studies from Chapter Two and explain possible reasons for differences.', 'Can readers distinguish your results, published evidence and your interpretation?'],
    conclusions: ['Answer each objective using the results you reported in Chapter Four.', 'Are all conclusions supported by the data without adding new results?'],
    recommendations: ['For each objective, link a recommendation to a finding and state who should do what, how and when.', 'Is each proposed action practical for the people responsible?'],
    implicationsToNursingPractice: ['Explain how your findings could inform practice in your health profession and study setting.', 'Have you described the limits of applying the findings elsewhere?'],
  },
  references: {
    content: ['Match each in-text citation to its full reference and check author names, dates and links.', 'Does every cited work have one entry, and is every entry cited?'],
  },
  appendices: {
    tools: ['Include the data collection tools in the order used by participants.', 'Do the items and response choices cover every objective?'],
    ethicalRequirements: ['Include only the relevant permission and ethics documents you actually hold.', 'Are sensitive details protected and pending permissions clearly identified?'],
    maps: ['Add a labelled map of the study area when relevant and credit its source.', 'Does it show the setting without identifying participants?'],
    pictures: ['Use only relevant images you have permission to share and add captions.', 'Have you removed identifying details and credited each source?'],
    informationSheets: ['Explain participation in plain language, including risks, choice and contact details.', 'Can a reader tell what taking part involves and how to decline?'],
    similarityReport: ['Include the actual similarity report for the final manuscript when required.', 'Does the report refer to the same document version you are submitting?'],
    budget: ['List each item, quantity, unit cost and total in a consistent currency.', 'Do all subtotals add up and match the planned activities?'],
    workPlan: ['Arrange activities by date and show their duration in the work plan.', 'Do the dates allow for approvals before data collection?'],
  },
};

export function sectionGuidance(context: UhpabWritingContext) {
  const { sectionKey, componentId, projectType } = context;
  const contract = getUhpabSectionContract(context);
  const preview = componentId === 'introduction' ? previews[sectionKey] : undefined;
  const tip = preview ? [preview.task,preview.check] : tips[sectionKey]?.[componentId];
  const policy = sectionCitationPolicy(sectionKey, componentId);
  const citationPolicy = sectionKey === 'references' || sectionKey === 'chapter4'
    || (sectionKey === 'preliminaryPages' && componentId !== 'definitions') ? 'none' : policy;
  const budget = sectionDraftBudget(sectionKey,componentId);
  const limits = [
    preview && sectionKey==='chapter2' ? 'Maximum of half a page' : preview ? 'Sample reports · '+preview.words+' words' : contract.maxWords && `Up to ${contract.maxWords} words`,
    !preview && budget && budget.basis==='drafting guidance' && ('Draft target: up to '+budget.maxCharacters+' characters'),
    contract.maxParagraphs && `${contract.maxParagraphs} paragraph${contract.maxParagraphs === 1 ? '' : 's'} maximum`,
    contract.listItems && ((context.objectiveCount || contract.listItems.min === contract.listItems.max) ? `${context.objectiveCount || contract.listItems.min} aligned items` : `${contract.listItems.min}–${contract.listItems.max} items`),
  ].filter(Boolean);
  return {
    source: ugandaGuide(sectionKey, componentId),
    literatureOpening: sectionKey === 'chapter2' && componentId === 'introduction',
    purpose: tip?.[0] || context.guidelines?.requirements?.[0] || contract.purpose,
    check: tip?.[1] || 'Does this section match your study and the information you can verify?',
    regionalHint: preview ? limits.join(' · ') : regionalHint(componentId),
    length: limits.join(' · '),
    citationPolicy,
    tense: sectionKey === 'chapter3'
      ? projectType === 'report' ? 'Use past tense for what you actually did.' : 'Use future tense for what you plan to do.'
      : '',
  };
}
