export const PILOT_PREFIX = '[Practice 43] ';
export const pilotTopics = ['Hand hygiene', 'Antenatal care', 'Cervical screening'] as const;
const assignments:Record<typeof pilotTopics[number],string>={
  'Hand hygiene':'hand-hygiene',
  'Antenatal care':'antenatal-care',
  'Cervical screening':'cervical-screening',
};
export const pilotPaths=pilotTopics.map(topic=>'/projects/practice?pilot=43&topic='+assignments[topic]);
export function pilotTopicIndex(params:URLSearchParams) {
  if(params.get('pilot')!=='43')return 0;
  return Math.max(0,pilotTopics.findIndex(topic=>assignments[topic]===params.get('topic')));
}
export const pilotChecks = [
  ['focus', 'Topic and objectives', 'Do both objectives match the study topic?'],
  ['methods', 'Questionnaire', 'Does each question measure its objective?'],
  ['generate', 'Drafting', 'Could you generate both practice copies?'],
  ['checks', 'Findings and discussion', 'Compare the report with the simulated results: 29 answers for A1 and 30 for B1.'],
  ['sources', 'Citations and references', 'Can you trace a claim to its publication?'],
  ['word', 'Word download', 'Check section breaks, tables and appendix labels.'],
  ['pdf', 'PDF download', 'Check the contents page, page numbers and charts.'],
] as const;
export const outcomes = ['Clear', 'Needed help', 'Blocked'] as const;
export type Answers = Partial<Record<typeof pilotChecks[number][0], typeof outcomes[number]>>;
export type PilotReview = {
  topic: typeof pilotTopics[number];
  perspective: 'Student' | 'Supervisor';
  answers: Answers;
};

// Only questionnaire labels and fixed choices. Never include manuscript or account fields.
export function pilotSummary(review: PilotReview) {
  const rows = pilotChecks.flatMap(([id, name]) => {
    const answer = review.answers[id];
    return answer && outcomes.includes(answer) ? [name + ': ' + answer] : [];
  });
  if (!rows.length || !pilotTopics.includes(review.topic) || !['Student', 'Supervisor'].includes(review.perspective)) return '';
  return [PILOT_PREFIX + review.topic + ' / ' + review.perspective, ...rows].join('\n');
}

export function pilotStage({ answers }: PilotReview) {
  const item = pilotChecks.find(([id]) => answers[id] === 'Blocked')
    ?? pilotChecks.find(([id]) => answers[id] === 'Needed help');
  if (!item) return 'general';
  return item[0] === 'word' || item[0] === 'pdf' ? 'export' : item[0];
}
