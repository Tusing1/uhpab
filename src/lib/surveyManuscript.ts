import type {Project} from '@/types';
import {p,h,table,cite,cap} from './annualManuscript';
import type {Answers} from './annualStudy';
import {analysisBasis,publishAnalysis,type Finding,type Presentation} from './responseAnalysis';
import {formulationListHtml,questionsFromSpecificObjectives} from './researchFormulation';
import {referenceParagraph} from './projectReferences';
import {assertManuscriptExportable} from './manuscriptCorrection';
import {savedSurvey,surveyDefinitions,type SurveyPlan} from './surveyStudy';
import {termPage} from './manuscriptReadiness';
import {getComponentContent} from './studentContent';

const list=(items:string[])=>items.slice(0,-1).join(', ')+' and '+items.at(-1);
function methods(s:SurveyPlan,m:Answers,actual?:string){
  const {data:d,questions,replay,attribution}=s;
  const report=!!actual;
  const use=report?'used':'will use';
  const source=replay?'Published questionnaire responses '+attribution+'. '+d.location+'. No new interviews are part of this analysis.':'';
  return {
    introduction:p('This chapter describes the design, setting, population, sample, selection criteria and variables. It explains the instrument, data handling, analysis, quality checks, ethical considerations, dissemination and limitations.'),
    studyDesign:p(m.studyDesign),studySetting:p(d.setting+'. '+m.studySetting),
    studyPopulation:p('The population of interest '+(report?'was':'is')+' '+d.population+' in '+d.setting+'. '+source),
    sampleSize:p('The target '+(report?'was':'is')+' '+d.size+(replay?' survey records.':' participants.')+' '+d.rationale),
    samplingMethod:p(d.sampling),inclusionExclusion:p(d.eligibility),
    studyVariables:table(['Measure','Item','Answer categories'],questions.map((q,i)=>[d.objectives[d.items[i].objective-1],q.code,q.options.join('; ')])),
    researchInstruments:p('The study '+use+' a structured '+(replay?'coding sheet with adapted questions corresponding to the published fields':'questionnaire with closed response categories')+'. Each item corresponds to one objective. A blank entry does not indicate a negative answer.'),
    dataCollection:p(actual||(replay?'Published responses will be mapped to the coded fields in Appendix 1. Only the selected answers and anonymous record codes will be used.':'After required permissions and consent, eligible participants will be invited to answer the coded questions voluntarily. Names will not be recorded on response forms.')),
    dataManagement:p(m.analysis),dataPresentation:p('The results '+(report?'were':'will be')+' presented in objective order using frequencies and percentages. Each percentage uses valid responses to that item only.'),
    qualityControl:p('The analysis '+(report?'checked':'will check')+' column names, unique record codes, permitted categories and missing responses. These checks cannot establish that the original answers were accurate.'),
    ethicalConsiderations:p(replay?'Only selected anonymous categories from the published survey '+attribution+' are included. No new ethical clearance or exemption is asserted. Institutional requirements must be confirmed.':
      'Institutional review, permission and informed consent must be documented before participation. Participation is voluntary and confidential. The analysis excludes personal identifiers. Supporting approvals must be checked separately.'),
    limitations:p(m.limitations),
    dissemination:p('The intended recipients are the school, supervisor and relevant nursing teams. A summary may be shared in accordance with applicable permissions.')
  };
}
export function surveyProposal(s:SurveyPlan,answers:Answers[],providers:string[]=['DeepSeek']){
  const {data:d,questions,objectives,replay,context,groups,sources,attribution}=s;
  const intro=answers[0];
  const researchQuestions=questionsFromSpecificObjectives(objectives);
  const purpose='to describe '+list(d.objectives)+' '+context+'.';
  const tools=p(replay?'Adapted coding questions for published answers '+attribution+'. These are not a verbatim copy of the original questionnaire. '+d.location:
    'Use an anonymous record code. Participation is voluntary. Select one response per question; leave unanswered items blank. Do not enter personal details.')+
    groups.map((_,i)=>h('Section '+(i+1)+': '+cap(d.objectives[i]))+
      table(['Code','Question','Select one'],questions.filter(q=>q.objective===objectives[i]).map(q=>[q.code,q.prompt,q.options.map((v,j)=>(j+1)+'. '+v+' [  ]').join('     ')]))).join('');
  const total=d.costs.reduce((sum,c)=>sum+c.rate*c.quantity,0);
  const chapters:Project['chapters']={
    _surveyPlan:d,_dataQuestions:questions,_objectiveCount:objectives.length,_sourcesLibrary:sources,
    _publishedData:replay,_surveyProviders:providers,
    preliminaryPages:{
      definitions:termPage('definitions',surveyDefinitions(s)).html,
      acronyms:p(...[...new Set([...d.acronyms,'UGX: Uganda shillings'])].sort())
    },
    chapter1:{
      introduction:p('This chapter presents the background, statement of the problem, purpose, objectives and research questions. It also covers the justification, significance and scope of the study.'),
      background:p(intro.context,...groups.map(g=>cite(g[0])),intro.link),
      statementOfProblem:p(intro.ideal,cite(groups[0].at(-1)!)+' '+intro.consequence,intro.gap),
      generalObjective:p('The purpose of this study is '+purpose),
      specificObjectives:formulationListHtml(objectives),researchQuestions:formulationListHtml(researchQuestions),
      justification:p(intro.justification),significance:p(intro.significance),
      scope:p('Content scope: '+cap(list(d.objectives))+' among '+d.population+'.','Geographical scope: '+d.setting+'.','Time scope: '+d.period+'.')
    },
    chapter2:{
      introduction:p('This chapter reviews published evidence on '+list(d.objectives)+'. It examines the relevance and limitations of the evidence for '+d.setting+'.'+(replay?' The source survey provides the local context '+attribution+'.':'')),
      body:groups.map((group,i)=>h('2.1.'+(i+1)+' '+cap(d.objectives[i]))+group.map((paper,j)=>p(cite(paper)+' '+answers[i+1]['study'+j])).join('')+p(answers[i+1].synthesis)).join('')
    },
    chapter3:methods(s,answers.at(-1)!),
    references:{content:[...sources].sort((a,b)=>a.apaReference.localeCompare(b.apaReference)).map(v=>referenceParagraph(v.apaReference)).join('')},
    appendices:{
      tools,
      ethicalRequirements:p('School and ethics requirements remain subject to institutional review. No letter or authorisation is represented by this text.'),
      informationSheets:p(replay?'This analysis uses published responses. No participants will be contacted.':
        'Draft participant information for review: The purpose is '+purpose+' Participation is voluntary. You may decline any question or stop without penalty. Do not provide names. The school must approve the full information sheet, contact arrangements, risks, consent process and data handling before recruitment.'),
      budget:table(['Item','Quantity','Unit rate (UGX)','Cost (UGX)','Justification'],[
        ...d.costs.map(c=>[c.item,String(c.quantity),String(c.rate),String(c.quantity*c.rate),c.reason]),['Total','','',String(total),'Projected costs']]),
      workPlan:table(['Activity','Stage 1','Stage 2','Stage 3','Stage 4'],[
        ['Review protocol and obtain permissions','X','','',''],[replay?'Prepare published fields':'Administer approved form','','X','',''],
        ['Check responses and analyse','','','X',''],['Discuss and prepare report','','','','X']])+p('Stage dates depend on institutional review and scheduling.'),
    }
  };
  chapters._surveyBasis=analysisBasis(chapters);
  assertManuscriptExportable({title:d.title,type:'proposal',chapters});
  return chapters;
}

export function surveyReport(proposal:Project,findings:Finding[],answers:Answers[],format:Presentation,fieldNotes:string,providers:string[]=['DeepSeek']){
  const s=savedSurvey(proposal);
  const {data:d,groups,replay,attribution,context}=s;
  const [method,discussion]=answers;
  const actual=replay?'The analysis used the published questionnaire files '+attribution+'. '+d.location+'. The selected items were recoded for descriptive analysis. No new fieldwork was undertaken.':fieldNotes;
  if(!actual.trim())throw Error('Describe how data were actually collected.');
  const source=proposal.chapters;
  const previous=Array.isArray(source._surveyProviders)?source._surveyProviders:['DeepSeek'];
  const used=[...new Set([...previous,...providers].filter(p=>p==='DeepSeek'||p==='Gemini'))];
  const {tools,ethicalRequirements,informationSheets}=source.appendices as Record<string,string>;
  const n=findings[0].total;
  const sections=groups.map((_,i)=>findings.filter(f=>f.number===i+1));
  const summary=(f:Finding)=>{
    const row=f.rows[0];
    return f.code+': '+row.frequency+' of '+f.valid+' ('+row.percentage+'%) selected "'+row.label+'" for "'+f.measure+'".'+(f.missing?' Missing: '+f.missing+'.':'');
  };
  const headline=sections.map(items=>summary(items[0])).join(' ');
  const introduction='This study described '+list(d.objectives)+' '+context+'.';
  const declared=replay?'This is a secondary analysis of published survey answers '+attribution+', not new student fieldwork.':'This is a descriptive cross-sectional survey.';
  const chapters=publishAnalysis({
    _surveyPlan:d,_objectiveCount:groups.length,_publishedData:replay,_sourcesLibrary:source._sourcesLibrary,_surveyProviders:used,
    _dataQuestions:source._dataQuestions,references:source.references,
    preliminaryPages:{
      definitions:getComponentContent(source,'preliminaryPages','definitions').trim()||termPage('definitions',surveyDefinitions(s)).html,
      acronyms:p(...d.acronyms.slice().sort()),dedication:d.dedication?p(d.dedication):'',
      acknowledgement:p((replay?'I acknowledge the investigators who published the survey data '+attribution+'. ':'')+used.join(' and ')+' assisted with drafting. Frequencies and percentages were calculated from the response file.'),
      abstract:[introduction,declared+' The analysis summarised '+n+' records using item-specific denominators.',headline,
        'These answers describe the respondents and do not establish causes. '+discussion.action0].join('\n\n')
    },
    chapter1:{...source.chapter1 as object,generalObjective:p('The purpose of this study was to describe '+list(d.objectives)+' '+context+'.')},
    chapter2:source.chapter2,chapter3:methods(s,method,actual),
    chapter4:{
      introduction:p('This chapter presents the response profile and findings by research objective. '+declared),
      demographicCharacteristics:p('The analysis included '+n+' records from '+d.setting+'. The target was '+d.size+'. No demographic breakdown was inferred from the response codes.'),
      objectiveFindings:sections.map((items,i)=>h('4.2.'+(i+1)+' '+cap(d.objectives[i]))+p(...items.map(summary))).join('')
    },
    chapter5:{
      introduction:p('This chapter discusses the findings by objective and presents recommendations, conclusions and implications for nursing practice.'),
      discussionOfFindings:sections.map((items,i)=>h('5.1.'+(i+1)+' Objective '+(i+1)+': '+cap(d.objectives[i]))+
        p(...items.map(summary),cite(groups[i].at(-1)!)+' '+discussion['discussion'+i])).join(''),
      recommendations:p(discussion.action0,discussion.action1,discussion.action2),
      conclusions:p(...sections.map((items,i)=>cap(d.objectives[i])+': '+items.map(f=>{
        const top=f.rows.filter(v=>v.frequency===Math.max(...f.rows.map(r=>r.frequency)));
        return 'For '+f.code+', '+(top.length>1?'the leading responses were tied ('+top.map(v=>v.label).join(', ')+').':'the most frequent answer was "'+top[0].label+'" ('+top[0].frequency+' of '+f.valid+').');
      }).join(' ')),'These self-reports do not establish observed performance or causal effects.'),
      implicationsToNursingPractice:p(discussion.implications)
    },
    appendices:{tools,ethicalRequirements,informationSheets}
  },findings,format,replay?undefined:'collected',d.title);
  assertManuscriptExportable({title:d.title,type:'report',chapters});
  return chapters;
}
