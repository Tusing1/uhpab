import { readResearchList, questionsFromSpecificObjectives, questionFocus } from './researchFormulation';
import { plainChapterText } from './chapterWorkspace';

type Section = Record<string, string>;
const clean = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const objectiveTerms = (text: string) => clean(text).split(' ').filter(word =>
  word.length >= 3 && !/^(the|and|for|from|among|with|what|how|are|was|were|will|that|assess|determine|find|establish|identify|explore|examine|describe|evaluate|measure|compare|investigate|level|associated|related|factors|factor|objective|specific|study)$/.test(word)
);
const textOf = (value: unknown) => typeof value === 'string' ? plainChapterText(value) : '';

export function compareStudySteps(one: Section, methods: Section) {
  const objectives = readResearchList(one.specificObjectives || '');
  const entries = readResearchList(one.researchQuestions || '');
  const heading = entries.findIndex(line => /^(?:[\d.]+\s+)?specific(?: research)? questions?\s*:?$/i.test(line));
  const questions = (heading < 0 ? entries : entries.slice(heading + 1))
    .flatMap(line => line.split(/(?<=\?)\s+/)).filter(Boolean);
  const vocabulary = objectives.map(item => new Set(objectiveTerms(item)));
  const measures = [methods.studyVariables, methods.researchInstruments, methods.dataCollection].map(textOf).join(' ');
  const analysis = textOf(methods.dataPresentation);
  const measureWords = new Set(objectiveTerms(measures)), analysisWords = new Set(objectiveTerms(analysis));
  const expected = objectives.map(objective => {
    try { return clean(questionFocus(questionsFromSpecificObjectives([objective])[0])); }
    catch { return ''; }
  });
  const rows = Array.from({length: Math.max(objectives.length, questions.length)}, (_, index) => {
    const objective = objectives[index] || '', question = questions[index] || '';
    // Ignore the population and setting shared across objectives. Word matches are prompts only.
    const distinct = [...(vocabulary[index] || [])].filter(term =>
      vocabulary.length > 1 && !vocabulary.some((other, i) => i !== index && other.has(term)));
    const key = clean(questionFocus(question));
    const matched = key ? expected.indexOf(key) : -1;
    const duplicate = key && questions.slice(0,index).some(q => clean(questionFocus(q)) === key);
    let advice = '';
    if (!objective) advice = 'There is no objective in this position. Check the order and remove any extra question.';
    else if (!question) advice = 'Write a question for this objective. Put each question on its own line.';
    else if (duplicate) advice = 'This question repeats an earlier one. Check which objective still needs a question.';
    else if (!question.endsWith('?')) advice = 'Write this as a direct question and end it with a question mark.';
    else if (matched >= 0 && matched !== index) advice = 'This wording follows objective ' + (matched + 1) + '. Check the order of your questions.';
    else if (matched !== index) advice = 'Compare the outcome, population and setting. Different wording can still ask the same question.';
    const missingMeasure = !!objective && (!measures.trim() || (distinct.length > 0 && !distinct.some(term => measureWords.has(term))));
    const missingAnalysis = !!objective && (!analysis || (distinct.length > 0 && !distinct.some(term => analysisWords.has(term))));
    return { number: index + 1, objective, question, advice, missingMeasure, missingAnalysis };
  });
  return { rows, objectives: objectives.length, questions: questions.length, measures: !!measures.trim(), analysis: !!analysis };
}
export type StudyComparison = ReturnType<typeof compareStudySteps>;
