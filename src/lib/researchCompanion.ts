import type { PlanStep, StudentPlan } from './studentPlan';
import { reviewObjectives } from './literatureNotes';
import { currentAnalysis, analysisState } from './responseAnalysis';
import { questionIndex, validateQuestion, type Question } from './studyData';
import { synthesisPreviews } from './researchSynthesis';
import { extractResearchCitations } from './researchCitations';
import { compareStudySteps } from './studyComparison';

type Chapters = Record<string,any>;
export type Action = { target: PlanStep; title: string; detail: string; fix: boolean };

// Compare only explicit same-claim tuples, not unrelated percentages in nearby sentences.
export function percentageChecks(text:string) {
  const issues = new Set<string>();
  const pattern = /(?:^|[^\d.,/-])(\d{1,7})\s*(?:of|\/|out of)\s*(\d{1,7})\s*(?:\(|,|=|:)\s*(\d{1,3}(?:\.\d{1,4})?)\s*%/gi;
  for (const [,count,base,pct] of text.matchAll(pattern)) {
    const decimals = pct.split('.')[1]?.length ?? 0;
    const expected = Number(count)*100/Number(base);
    if (!Number(base) || Number(count)>Number(base)) issues.add(count+' of '+base+': check the numerator and denominator.');
    else if (Math.abs(expected-Number(pct))>0.5*10**-decimals+1e-9)
      issues.add(count+' of '+base+' is '+Number(expected.toFixed(Math.max(1,decimals)))+'%, not '+pct+'%. Check whether weighting applies.');
  }
  return [...issues];
}

export function companion(chapters:Chapters, plan:StudentPlan, report:boolean) {
  const actions:Action[]=[];
  const step=(section:string,id:string)=>plan.steps.find(s=>s.section===section && s.component===id);
  function add(target:PlanStep|undefined,title:string,detail:string,fix=false) {
    if(target) actions.push({target,title,detail,fix});
  }
  const objectives=reviewObjectives(chapters);
  const comparison=compareStudySteps(chapters.chapter1||{},chapters.chapter3||{});
  const instrument=step('chapter3','researchInstruments');
  const findings=step('chapter4','objectiveFindings');
  const questions:Question[]=Array.isArray(chapters._dataQuestions)?chapters._dataQuestions:[];
  const linked=new Map<number,string[]>();
  let invalid=false;
  for(const q of questions){
    try {
      if(validateQuestion(q,questions.filter(v=>v!==q),objectives)){invalid=true;continue;}
      const index=questionIndex(q,objectives);
      linked.set(index,[...(linked.get(index)||[]),q.code]);
    } catch {invalid=true;}
  }
  const results=report?currentAnalysis(chapters):[];
  const stale=report && analysisState(chapters)==='stale';
  const coverage=objectives.map((objective,i)=>({
    objective,codes:linked.get(i)||[],results:results.filter(f=>f.number===i+1),
  }));
  if(stale) add(findings,'Recheck the response file','The objectives, questionnaire or results register changed. Reanalyse before using earlier tables, text or defence slides.',true);
  if(invalid) add(instrument,'Repair the question links','A saved question is invalid or no longer matches one current objective. Review the codebook before collecting or analysing responses.',true);
  if(!objectives.length) add(step('chapter1','specificObjectives'),'Set the study objectives','Write each specific objective on its own line before linking questions.',true);
  else if(!step('chapter1','researchQuestions')?.text) add(step('chapter1','researchQuestions'),'Connect questions to objectives','Write one question per objective, in the same order.',true);
  else if(comparison.questions!==objectives.length)
    add(step('chapter1','researchQuestions'),'Check the question count',objectives.length+' objectives and '+comparison.questions+' questions detected. Put each question on a separate line and check the order.');
  else for(const row of comparison.rows.filter(r=>r.advice))
    add(step('chapter1','researchQuestions'),'Compare question '+row.number,row.advice);
  if(!instrument?.text && !step('appendices','tools')?.text && !questions.length)
    add(instrument,'Describe the collection tool','For a survey, open Build questionnaire. For interviews or records, describe the guide or extraction form instead.');
  if(questions.length && linked.size<objectives.length)
    add(instrument,'Check data coverage','No linked column for objective '+coverage.flatMap((r,i)=>r.codes.length?[]:[i+1]).join(', ')+'. Explain qualitative or manually analysed evidence separately.');
  if(report){
    if(!results.length && !stale && questions.length && !findings?.text)
      add(findings,'Analyse the responses','Open Analyse responses with the anonymous file, or enter verified manual findings.');
    if(results.length){
      const pending=synthesisPreviews(chapters,'chapter4','objectiveFindings').filter(p=>!p.supported);
      if(pending.length) add(findings,'Compare Chapter Four with the reviewed data','Current summaries not found verbatim: '+pending.map(p=>p.code).join(', ')+'. Compare any paraphrases before appending text.');
      const target=step('chapter3','sampleSize');
      const planned=target?.text.match(/\bsample size\s*(?:of|was|is|=|:)?\s*(\d+)\b/i);
      const records=results[0].total+(results[0].skipped??0);
      if(planned && Number(planned[1])!==records)
        add(target,'Explain the response count','Sample size: '+planned[1]+'. File rows: '+records+'. Separate recruitment, returned forms and valid answers.');
    }
    for(const s of plan.steps.filter(s=>['chapter4','chapter5'].includes(s.section)||s.component==='abstract')){
      for(const issue of percentageChecks(s.text)) add(s,'Recalculate this percentage',issue);
      if(/\bcross[- ]sectional\b/i.test(step('chapter3','studyDesign')?.text||'') &&
        /\b(?:proved|proves|established|demonstrated|confirmed)\s+(?:a\s+)?causal (?:relationship|link|effect)|\b(?:directly caused|guarantees? improved)\b/i.test(s.text.replace(/\b(?:not|never|cannot|no)\s+(?:be\s+)?(?:directly caused|proved|established|demonstrated|confirmed)/gi,'')))
        add(s,'Limit the claim to this design','A cross-sectional observation alone cannot establish cause and effect. Describe the observed association and its limits.');
    }
    const discussion=step('chapter5','discussionOfFindings');
    if(discussion?.text && !extractResearchCitations(discussion.text).length)
      add(discussion,'Compare with earlier evidence','No author-year citation detected. Compare a finding with a study you read in Chapter Two and explain differences.');
    if(findings?.text) for(const [id,title] of [['discussionOfFindings','Discuss each finding'],['conclusions','Answer each objective'],['recommendations','Name a practical action'],['implicationsToNursingPractice','Explain the implications for nursing practice']]){
      const s=step('chapter5',id);
      if(!s?.text) add(s,title,'Use only evidence from Chapter Four. Distinguish your interpretation from the measured results.',true);
    }
  }
  for(const missing of plan.missing) add(missing.step,'Trace '+missing.citation.author+' ('+missing.citation.year+')','No complete matching reference detected. Check the original before adding or correcting the entry.');
  if(!plan.refs.text && step('chapter2','body')?.text) add(plan.refs,'Complete the references','Match each cited work with a readable entry. Verify the author, date and title against the publication.',true);
  return {coverage,actions,stale};
}
