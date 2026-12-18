import {paperMatches} from './collectionPlan';
import { skipNote, paperNote, type Finding } from './responseAnalysis';
import { reviewObjectives } from './literatureNotes';
import {
  answerIndex, clean, dataset, interpretation, questionIndex, summarise, validateQuestion,
  type Dataset, type Question,
} from './studyData';

type Batch = { findings: Finding[]; errors: string[]; warnings: string[] };

const aggregate = /^(?:(?:(?:grand|sub)\s*)?totals?|summary|frequenc(?:y|ies)|percent(?:age)?s?|counts?|mean|median|average|sample size|std dev|sd|%)\s*:?$/i;
const identifier = /\b(?:(?:first|last|full|given|patient|participant|respondent|sur) ?names?|e ?mail|phone(?: ?number)?|mobile number|telephone|contact number|address|nin|htin|dob|date ?of ?birth|birth ?date|(?:patient|national|respondent|participant|student|hospital|medical record) ?(?:id|number|no))\b/i;
const unsafe = (s: string) => /[<>\p{Cc}]|^\s*[=+@-](?!\d)|\S+@\S+|\d{9,}/u.test(s);
const restricted = (s: string) => {
  const words = s.replace(/[_-]+/g, ' ').trim();
  return aggregate.test(words) || identifier.test(words) ||
    /^(?:id|name|mobile|contact|notes?|comments?|description|other specify|free text|open ended|text)\s*\??$/i.test(words) ||
    /\b(?:your names?|name of (?:the )?(?:respondent|patient|participant)|free ?text|open ended|write in|please specify)\b/i.test(words);
};

export const unsafeAggregateLabel=(label:string)=>unsafe(label)||restricted(label);

function isQuestion(q: unknown): q is Question {
  if (!q || typeof q !== 'object') return false;
  const item = q as Record<string, unknown>;
  if (typeof item.code !== 'string' || typeof item.prompt !== 'string' ||
      typeof item.objective !== 'string' || !Array.isArray(item.options) ||
      item.options.length > 30 || !item.options.every(v => typeof v === 'string')) return false;
  // Older codebooks encode numeric measures as an empty options list.
  const kinds = item.options.length ? ['single', 'category'] : ['number', 'numeric'];
  return [item.response, item.kind, item.type].every(t => t === undefined || (typeof t === 'string' && kinds.includes(t)));
}

function sameCode(a: string, b: string) {
  return clean(a) === clean(b) || (Number.isFinite(Number(a)) && Number(a) === Number(b));
}

export function responseBatch(chapters: Record<string, any>, data: Dataset, missingCode: string): Batch {
  const findings: Finding[] = [], errors: string[] = [], warnings: string[] = [];
  const fail = (message: string): Batch => ({ findings: [], errors: [message], warnings });
  const questions: Question[] = chapters._dataQuestions;
  if (!Array.isArray(questions) || !questions.length || questions.length > 79 || !questions.every(isQuestion)) {
    return fail('Check the codebook. Use 1 to 79 numeric or single-choice questions with valid answer labels.');
  }
  const objectives = reviewObjectives(chapters);
  const missing = missingCode.trim();
  if (missing && (unsafe(missing) || restricted(missing) || missing.length > 100)) {
    return fail('Choose a short, unambiguous missing code.');
  }

  // Recheck direct Dataset inputs as well as files parsed through the import UI.
  let checked: Dataset;
  try {
    checked = dataset([data.headers, ...data.rows]);
  } catch (error) {
    return fail(error instanceof Error && error.constructor === Error ? error.message : 'Check response headers and rows.');
  }
  const columns = checked.headers.map(clean);
  const id = columns.indexOf('record_id');
  if (id < 0) warnings.push('No record_id column. Check for duplicate responses manually.');
  if (data.trimmed || checked.trimmed) warnings.push('Surrounding spaces were removed from responses.');
  const codes = new Set(questions.map(q => clean(q.code)));
  if (columns.some(c => c !== 'record_id' && !codes.has(c))) {
    errors.push('Remove unknown columns. Use only codebook columns and optional record_id.');
  }

  questions.forEach((q, i) => {
    const prefix = 'Question ' + (i + 1) + ': ';
    const problem = validateQuestion(q, questions.filter((_, j) => j !== i), objectives);
    if (problem) return errors.push(prefix + problem);
    const column = columns.indexOf(clean(q.code));
    if (column < 0) return errors.push(prefix + 'missing response column.');
    const index = questionIndex(q, objectives);
    if(q.paper&&missing&&[...q.paper.codes,...q.paper.excluded.map(x=>x[0])].some(c=>clean(c)===clean(missing)))
      errors.push(prefix+'the missing code conflicts with a paper answer.');
    if (q.prompt.length > 240 || unsafe(objectives[index]) ||
        [q.code, q.prompt, ...q.options].some(v => unsafe(v) || restricted(v)) ||
        q.options.some(v => v.length > 100 || v.trim() !== v)) {
      return errors.push(prefix + 'remove identifiers, free text, unsafe labels or summary fields.');
    }
    if (missing && q.options.some((v, n) => sameCode(v, missing) || sameCode(String(n + 1), missing))) {
      errors.push(prefix + 'the missing code conflicts with a defined answer.');
    }
  });
  if (errors.length) return { findings: [], errors, warnings };

  if(questions.some(q=>q.paper)&&
    (typeof chapters.appendices?.tools!=='string'||!paperMatches(chapters.appendices.tools,questions)))
    return fail('Appendix 1 differs from the linked questions. Check the wording and answer key against the form used for collection.');

  const blank = checked.rows.findIndex(row => row.every((value, i) => i === id || !value));
  if (blank >= 0) return fail('No answers in row ' + (blank + 2) + '. Check the original responses.');
  if (id >= 0 && checked.rows.some(row => unsafe(row[id]) || aggregate.test(row[id].replace(/[_-]/g, ' ')) || !/^[\p{L}\p{N}._-]+$/u.test(row[id]))) {
    return fail('Use anonymous record_id codes only. Remove identifiers and summary rows.');
  }

  for (const q of questions) {
    const column = columns.indexOf(clean(q.code));
    const numeric = !q.options.length;
    if (numeric && missing && checked.rows.some(row => row[column] && clean(row[column]) !== clean(missing) && sameCode(row[column], missing))) {
      errors.push(q.code + ': inconsistent numeric spellings of the missing code.');
      continue;
    }
    let eligible=checked;
    if(q.askIf){
      const rule=q.askIf;
      const parent=questions.find(p=>p.code===rule.code)!;
      const gate=columns.indexOf(clean(rule.code));
      const rows=checked.rows.filter((row,i)=>{
        const idx=answerIndex(parent.options,row[gate]);
        if(idx<0 && errors.length<12)errors.push(q.code+': unknown eligibility at row '+(i+2)+'. Check '+rule.code+'.');
        if(parent.options[idx]===rule.answer)return true;
        if(row[column] && errors.length<12)errors.push(q.code+': expected a blank skipped cell at row '+(i+2)+'.');
        return false;
      });
      eligible={...checked,rows};
    }
    const skipped=checked.rows.length-eligible.rows.length;
    const paper=q.paper;
    const exclusions=paper?.excluded.map(()=>0);
    if(paper&&exclusions){
      const rows=eligible.rows.map((row,i)=>{
        const answer=row[column].toUpperCase();
        if(!answer||clean(answer)===clean(missing))return row;
        const index=paper.codes.indexOf(answer);
        const exclude=paper.excluded.findIndex(([c])=>c===answer);
        if(exclude>=0)exclusions[exclude]++;
        else if(index<0&&errors.length<12)errors.push(q.code+': unknown paper code in row '+(i+2)+'.');
        const copy=row.slice();
        copy[column]=index<0?'':q.options[index];
        return copy;
      });
      eligible={...eligible,rows};
    }
    const result = summarise(eligible, column, numeric, missing, q.options);
    if (result.invalid.length) {
      const numbers=result.invalid.slice(0,10).map(n=>checked.rows.indexOf(eligible.rows[n-2])+2);
      errors.push(q.code + ': invalid responses in rows ' + numbers.join(', ') + '.');
      continue;
    }
    const summary = interpretation(result);
    if (!summary) {
      errors.push(q.code + ': no valid summary. Check missing values and answer labels.');
      continue;
    }
    const index = questionIndex(q, objectives);
    const { valid, missing: excluded, total, rows } = result;
    if (excluded) warnings.push(q.code + ': ' + excluded + ' missing response' + (excluded===1?'':'s') + ' excluded.');
    findings.push({
      code: q.code, objective: objectives[index], number: index + 1, measure: q.prompt.trim(),
      summary:summary+skipNote(skipped)+paperNote(q,exclusions,excluded), valid, missing: excluded, total, rows,...(skipped?{skipped}:{}),
      ...(exclusions?{exclusions}:{}),
    });
  }
  return { findings: errors.length ? [] : findings, errors, warnings };
}
