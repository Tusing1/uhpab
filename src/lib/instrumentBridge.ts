import { objectiveKey, reviewObjectives } from './literatureNotes';
import { instrumentFromProject, instrumentSignature } from './researchInstrument';
import { readResearchList } from './researchFormulation';
import { studyProfile } from './researchStudyTools';
import { clean, questionIndex, validateQuestion, type Question } from './studyData';

type Chapters = Record<string, any>;
type Bridge = { source: 'instrument' | 'starters'; items: Question[]; messages: string[] };

function starter(objective: string, title: string) {
  const focus = objective.replace(/^to\s+\w+\s+(?:the\s+)?/i, '')
    .split(/\s+(?:among|at|within)\s+/i)[0].replace(/[.?!]+$/, '').trim();
  // Use a concrete recall window, not satisfaction ratings, for reported behaviour.
  const responses = ['Yes', 'No', 'Not applicable', 'Not sure'];
  if (/^(?:self[- ]reported )?hand hygiene practices$/i.test(focus))
    return {prompt:'Did you clean your hands before every patient contact on your last shift?',options:responses};
  if (/^water access barriers$/i.test(focus) && /\bhand hygiene\b/i.test(title))
    return {prompt:'Did a lack of water make hand hygiene difficult during your last shift?',options:responses};
  if (/^timing of antenatal care attendance$/i.test(focus))
    return {prompt:'When was your first antenatal visit in your most recent pregnancy?',options:['By 12 completed weeks','After 12 completed weeks','No visit','Not sure']};
  if (/^reported barriers$/i.test(focus) && /\bantenatal care attendance\b/i.test(title))
    return {prompt:'Did you encounter any barriers to attending antenatal care during your most recent pregnancy?',options:responses};
  if (/^practices (?:regarding|towards|of|on) cervical cancer screening$/i.test(focus))
    return {prompt:'Have you ever undergone cervical cancer screening?',options:responses};
  const knowledge = focus.match(/^(?:level of )?(?:knowledge|awareness|understanding) (?:of|about|on|regarding)\s+(.+)/i);
  if (knowledge) return {
    prompt: 'How familiar are you with ' + knowledge[1] + '?',
    options: ['Not at all familiar', 'Slightly familiar', 'Moderately familiar', 'Very familiar', 'Not sure'],
  };
  const access = focus.match(/^(?:access to|availability of)\s+(.+)/i);
  if (access) return {
    prompt: 'When you last needed ' + access[1] + ', were you able to obtain it?',
    options: ['Yes', 'No', 'Not needed', 'Not sure'],
  };
  const month = objective.match(/\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+20\d{2}\b/gi);
  const period = month?.length === 1 ? 'in ' + month[0] : 'during the study period';
  const attitude=focus.match(/^(?:attitudes?|perceptions?) (?:towards?|of|about|to|regarding)\s+(.+)/i);
  if(attitude)return {
    prompt:'What is your view of '+attitude[1]+'?',
    options:['Very unfavourable','Unfavourable','Neutral','Favourable','Very favourable','No opinion'],
  };
  const practice=focus.match(/^(?:use|uptake|utilisation|utilization|practice|frequency of use) of (.+)/i);
  if(practice)return {
    prompt:'How many times did you '+(/^practice/i.test(focus)?'practise ':'use ')+practice[1]+' '+period+'?',
    options:[],
  };
  if (/^(?:level of |rate of )?(?:practical |class |session |lecture )?attendance\b/i.test(focus)) return {
    prompt: 'How many scheduled sessions did you attend ' + period + ' (' + focus + ')?',
    options: [],
  };
  if (/^(?:scheduling |timetable )?(?:barriers|obstacles|challenges)\b/i.test(focus)) return {
    prompt: 'Did you encounter any ' + focus + ' ' + period + '?',
    options: ['Yes', 'No', 'Not applicable', 'Not sure'],
  };
  return {
    prompt: 'Which option best describes your experience with ' + focus + '?',
    options: ['Very negative', 'Negative', 'Neither negative nor positive', 'Positive', 'Very positive', 'Not applicable'],
  };
}

export function bridgeQuestionError(item: Question, others: Question[], objectives: string[]) {
  if (item.prompt.length > 240 || item.options.join('\n').length > 600 || item.options.some(o => o.length > 100 || /[\r\n]/.test(o)))
    return 'Shorten the question or answer labels in the tool before importing.';
  if (/\b(?:full name|your name|(?:phone|telephone|mobile|contact) number|e-?mail|(?:home|your|residential) address|date of birth|patient (?:id|number)|htin|nin)\b/i.test(item.prompt))
    return 'Remove personal identifiers before importing.';
  if (others.some(q => objectiveKey(q.prompt) === objectiveKey(item.prompt)))
    return 'This question is already in the list.';
  return validateQuestion(item, others, objectives);
}

/** Preview new columns only. Never write to the project or infer response values. */
export function instrumentBridge(chapters: Chapters, title: string, type: 'proposal' | 'report', splitMultiple=false): Bridge {
  const form = { chapters, title, progress: {} };
  const instrument = instrumentFromProject(form);
  const saved = chapters._researchInstrument || chapters._studyContext?._researchInstrument;
  const result: Bridge = { source: saved ? 'instrument' : 'starters', items: [], messages: [] };
  const { items, messages } = result;
  const stop = (message: string) => {
    messages.push(message);
    return result;
  };
  const objectives = reviewObjectives(chapters);
  if (!objectives.length) return stop('Add your specific objectives in Chapter One first.');
  if (new Set(objectives.map(objectiveKey)).size !== objectives.length)
    return stop('Make the Chapter One objectives distinct before linking questions.');
  const existing: Question[] = chapters._dataQuestions ?? [];
  if (!Array.isArray(existing) || existing.some(q => !q || typeof q.code !== 'string' || typeof q.prompt !== 'string' ||
    typeof q.objective !== 'string' || !Array.isArray(q.options) || q.options.some(o => typeof o !== 'string')))
    return stop('Check the saved question list first. No questions have been replaced.');
  if (existing.some(q => questionIndex(q, objectives) < 0))
    return stop('An existing question has a stale objective link. Review its objective before adding questions.');
  if (existing.length >= 79) return stop('The question list already has the maximum of 79 columns.');
  if (saved && (!instrument || instrument.version !== 1))
    return stop('The saved instrument could not be read. Review it in the tool builder.');
  if (instrument) {
    const signature = instrumentSignature(form, type);
    const linked = readResearchList(studyProfile(form, type).objectives);
    if (signature !== instrument.objectiveSignature || linked.length !== objectives.length ||
      linked.some((o, i) => objectiveKey(o) !== objectiveKey(objectives[i])))
      return stop('The saved instrument is stale. Review the study details and reconfirm the tool before importing.');
    if (instrument.kind === 'interview')
      return stop('Interview responses are open text. Only numeric and single-choice questions can be imported.');
  }

  let next = 1;
  function propose(label: string, objective: string, prompt: string, options: string[]) {
    const others = [...existing, ...items];
    if (others.length >= 79) {
      messages.push(label + ' skipped: the limit is 79 questions.');
      return;
    }
    while (others.some(q => clean(q.code) === 'q' + next)) next++;
    const item = { code: 'Q' + next, objective, prompt: prompt.trim(), options: options.map(o => o.trim()) };
    const error = bridgeQuestionError(item, others, objectives);
    if (error) messages.push(label + ' skipped: ' + error);
    else items.push(item);
  }

  if (instrument) {
    instrument.questions.forEach((q, i) => {
      const label = 'Item ' + (i + 1);
      const objective = objectives[q.objective - 1];
      if (q.objective === 0) messages.push(label + ' demographics: enter separate category counts in Chapter Four, section 4.1.');
      else if (!objective) messages.push(label + ' skipped: the objective is missing.');
      else if (q.response === 'multiple') {
        if(!splitMultiple) messages.push(label + ' skipped: multiple selections need separate columns.');
        else if(q.options.length<2 || existing.length+items.length+q.options.length>79)
          messages.push(label+' skipped: check options and remaining column capacity.');
        else {
          messages.push(label+': multiple selections use one Yes/No column per option. Record No explicitly; blanks mean missing.');
          for(const answer of q.options) propose(label+' '+answer,objective,q.text+' / '+answer,['Yes','No']);
        }
      }
      else if (q.response === 'text') messages.push(label + ' skipped: open text is not a numeric or single-choice response.');
      else if (q.response === 'single' ? q.options.length < 2 : q.options.length !== 0)
        messages.push(label + ' skipped: the response type and answer labels do not match.');
      else propose(label, objective, q.text, q.options);
    });
    if (!instrument.questions.length) messages.push('The saved instrument has no questions.');
  } else {
    objectives.forEach((objective, i) => {
      if (existing.some(q => questionIndex(q, objectives) === i)) return;
      const { prompt, options } = starter(objective, title);
      const label = 'Objective ' + (i + 1);
      if (/last shift|most recent pregnancy|ever undergone/.test(prompt))
        messages.push(label + ': check the recall period and eligibility. One item does not measure every aspect of this objective.');
      if (!options.length) messages.push(label + ': a count is not a rate. Record the number of scheduled sessions separately for a rate.');
      if (prompt.startsWith('Did you encounter')) messages.push(label + ': add one item per barrier to identify which ones were reported.');
      if (prompt.startsWith('How familiar')) messages.push(label + ': self-rated familiarity is not a knowledge score. Use verified knowledge items for scoring.');
      if (prompt.startsWith('How many times')) messages.push(label + ': confirm the recall period, unit and whether a count or a yes/no answer fits your objective.');
      if (prompt.startsWith('Which option')) messages.push(label + ': this scale measures experience only. Replace it if your objective measures something else.');
      propose('Objective ' + (i + 1), objective, prompt, options);
    });
    if (!items.length && !messages.length) messages.push('Every objective already has a question.');
  }
  return result;
}
