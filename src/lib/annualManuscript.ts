import {referenceParagraph} from './projectReferences';
import {formulationListHtml, questionsFromSpecificObjectives} from './researchFormulation';
import {assertManuscriptExportable} from './manuscriptCorrection';
import type {AnnualStudy, Answers} from './annualStudy';
import type {ChapterSource} from './chapterWorkspace';

const esc=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const p=(...lines:string[])=>lines.map(line=>'<p>'+esc(line)+'</p>').join('');
const h=(s:string)=>'<h3>'+esc(s)+'</h3>';
const table=(head:string[],rows:string[][])=>'<table><thead><tr>'+head.map(t=>'<th>'+esc(t)+'</th>').join('')+'</tr></thead><tbody>'+
  rows.map(row=>'<tr>'+row.map(t=>'<td>'+esc(t)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
const cite=(s:ChapterSource)=>s.notes.replace(/[. ]+$/,'')+' '+s.citationText+'.';
const cap=(s:string)=>s[0].toUpperCase()+s.slice(1);
export {p,h,table,cite,cap};
const change=(a:number,b:number)=>b>a?'increased':b<a?'decreased':'was unchanged';
function results(s:AnnualStudy){
  const {rows,names,first,last}=s;
  return (['a','b','gap'] as const).map((key,i)=>{
    const label=i===2?'The signed gap':names[i];
    const value=(v:number)=>v+(i===2?' percentage point'+(Math.abs(v)===1?'':'s'):'%');
    const vals=rows.map(r=>r[key]);
    const low=Math.min(...vals),high=Math.max(...vals);
    const years=(v:number)=>rows.filter(r=>r[key]===v).map(r=>r.year).join(', ');
    const changes=rows.slice(1).map((r,j)=>({r,prev:rows[j],delta:+(r[key]-rows[j][key]).toFixed(3)}));
    const largest=changes.sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta))[0];
    const {r,prev,delta}=largest;
    const summary=label+' was '+value(first[key])+' in '+first.year+' and '+value(last[key])+' in '+last.year+'.';
    const range=low===high?'The value was unchanged throughout the study period.':
      'The lowest value was '+value(low)+' ('+years(low)+') and the highest was '+value(high)+' ('+years(high)+').';
    const detail=!delta?'': ' The largest absolute annual change was '+Math.abs(delta)+' percentage point'+(Math.abs(delta)===1?'':'s')+
      '. Between '+prev.year+' and '+r.year+', '+names[0]+' '+change(prev.a,r.a)+' and '+names[1]+' '+change(prev.b,r.b)+'.';
    const conclusion=label+' '+(first[key]===last[key]?'had the same value at both endpoints':last[key]>first[key]?'was higher at the end of the period than at the beginning':'was lower at the end of the period than at the beginning')+
      (changes.some(c=>c.delta>0)&&changes.some(c=>c.delta<0)?', although the direction of change varied between years.':'.');
    return {summary,range,detail,conclusion};
  });
}
function appendices(s:AnnualStudy,report:boolean){
  const {sources,rows,data,names}=s;
  const tools=h('Document extraction sheet')+p('Use one row per year. Record only the published percentages for '+data.population+' in '+data.setting+'. Use the same release for both indicators. Do not enter personal identifiers.')+
    h('Tool 1: Source and eligibility check')+table(['Item','Required information','Entry'],[
      ['A1','Publication and revision',''],['A2','Source link and page numbers',''],['A3','Setting and denominator',''],['A4','Indicators and reporting period',''],['A5','Eligibility and reason for any exclusion','']])+
    h('Tool 2: Annual estimates')+table(['Year','Page',names[0]+' (%)',names[1]+' (%)','Gap (points)','Checked'],rows.map(r=>[r.year,'','','','','']))+
    p('Transcribe both estimates before calculating the gap. If either estimate is absent, record it as missing and do not calculate the gap. Check the source and sign of the difference before analysis.')+
    h('Analyst key')+table(['Field','Definition'],[[names[0],data.first],[names[1],data.second],['Gap',names[0]+' minus '+names[1]+' in percentage points'],['Source',data.location+' '+sources[0].citationText]]);
  const shared={
    tools,ethicalRequirements:p('Only published aggregate estimates are included. The source and revision are recorded for attribution. Institutional review and reuse requirements must be confirmed by the school. No approval or exemption is claimed.'),
    maps:p('The comparison covers '+data.setting+' as one geographical unit. The series does not identify field sites for mapping.'),
    pictures:p('The source contains annual estimates rather than observations of people or facilities. No field photographs form part of this study.'),
    informationSheets:p('The units of analysis are published annual records. No participants are approached and no individual information is requested. The applicability of participant documentation is subject to institutional review.')
  };
  if(report)return shared;
  return {...shared,
    budget:table(['Item','Quantity','Unit rate (UGX)','Cost (UGX)','Justification'],[['Source access','1','0','0','Publicly available publication'],['Travel','0','0','0','No field visits'],['Questionnaires','0','0','0','No recruitment'],['Total','','','0','Additional funding requested']])+
      p('This plan assumes existing access to a computer and internet. It excludes the value of staff time, software, connectivity and any later printing or submission costs.'),
    workPlan:table(['Activity','Stage 1','Stage 2','Stage 3','Stage 4'],[
      ['Review objectives and requirements','X','','',''],['Extract and check estimates','','X','',''],['Compare estimates and draw graph','','','X',''],['Discuss, revise and prepare submission','','','','X']])+
      p('Stages show the order of activities. School review and submission dates depend on the institutional timetable.')
  };
}

export function annualManuscripts(s:AnnualStudy,parts:Answers[],providers:string[]){
  const {first,last,data,names,focus,period,context,themes,sources,rows}=s;
  const [intro,l1,l2,l3,planned,completed,practice]=parts;
  const main=sources[0].citationText;
  const objectives=focus.map((f,i)=>(i<2?'To describe the annual ':'To determine the annual ')+f+' '+context+'.');
  const questions=questionsFromSpecificObjectives(objectives).map(q=>q.replace(/^What is /,'What was '));
  const variables=table(['Variable','Definition','Measurement'],[
    ...names.map((name,i)=>[name,focus[i],'Percentage of '+data.population+' for each year']),
    ['Annual gap','Difference between the two percentages',names[0]+' minus '+names[1]+' in percentage points']]);
  const findings=results(s);
  const labels=focus.map(cap);
  const providersUsed=[...new Set(providers)].join(' and ');
  const studySource=data.location+' '+main;
  const shared={
    _publishedData:true,_objectiveCount:3,_sourcesLibrary:sources,
    _annualDraft:{version:1,providers},
    references:{content:[...sources].sort((a,b)=>a.apaReference.localeCompare(b.apaReference)).map(v=>referenceParagraph(v.apaReference)).join('')},
    chapter2:{
      introduction:p(cite(themes[0].at(-1)!)+' This chapter reviews evidence on '+data.first+', '+data.second+' and the interpretation of the difference between the two indicators.'),
      body:themes.map((group,i)=>{
        const section=[l1,l2,l3][i];
        return h('2.1.'+(i+1)+' '+labels[i])+group.map((paper,j)=>p(cite(paper)+' '+section['study'+j])).join('')+p(section.synthesis);
      }).join('')
    }
  };
  const prelim={
    acronyms:p(...[...data.acronyms,'UGX: Uganda shillings'].filter((v,i,a)=>a.indexOf(v)===i).sort()),
    definitions:p(...names.map((n,i)=>n+': '+cap(focus[i])+' expressed as a percentage of '+data.population+' in a calendar year.'),
      'Annual record: A pair of estimates for the same setting, population and calendar year.',
      'Percentage-point gap: The signed difference obtained by subtracting '+names[1]+' from '+names[0]+' for the same year.')
  };
  function chapter1(report:boolean){
    return {
      introduction:p('This chapter presents the background, statement of the problem, purpose, specific objectives and research questions. It also covers the justification, significance and scope of the study.'),
      background:p(intro.broader,cite(themes[0][0])+' '+intro.international,cite(themes[1].at(-1)!)+' '+intro.national,
        'The published series provides separate estimates of '+data.first+' and '+data.second+' '+context+' '+main+'. '+intro.gap),
      statementOfProblem:p(intro.ideal,'In '+data.setting+', the published estimates for '+last.year+' were '+last.a+'% for '+names[0]+' and '+last.b+'% for '+names[1]+' '+main+'. '+intro.consequence,intro.need),
      generalObjective:p('The purpose of this study '+(report?'was':'is')+' to describe '+data.first+', '+data.second+' and the annual difference between them '+context+'.'),
      specificObjectives:formulationListHtml(objectives),researchQuestions:formulationListHtml(questions),
      significance:p(intro.significance),justification:p(intro.justification),
      scope:p('Content scope: The study '+(report?'covered ':'will cover ')+names.join(', ')+ ' and the annual percentage-point difference among '+data.population+'.',
        'Geographical scope: The unit of comparison '+(report?'was ':'will be ')+data.setting+' as a whole.',
        'Time scope: The records cover the calendar years '+period+'.')
    };
  }
  function chapter3(report:boolean){
    const methods=report?completed:planned;
    const use=report?'used':'will use';
    return {
      ...Object.fromEntries(Object.entries(methods).map(([key,line])=>[key,p(line)])),
      introduction:p('This chapter describes the study design, setting, population, sample size, sampling method and eligibility criteria. It presents the variables, instruments, data collection, management, analysis and presentation procedures. It also covers quality control, ethical considerations, study limitations and dissemination.'),
      studyPopulation:p('The study population '+(report?'comprised':'will comprise')+' annual published estimates '+context+'. Each observation represents a year, not an individual.'),
      sampleSize:p('The study '+use+' all '+rows.length+' eligible annual pairs for '+period+'. The number of calendar years defines the size of the series. A sample size formula for individual respondents is therefore not applicable.'),
      inclusionExclusion:p('Inclusion criteria: Annual records with both published estimates for '+data.population+' in '+data.setting+' within the selected period and revision.',
        'Exclusion criteria: Duplicate years, estimates for other populations or revisions, and records missing either measure. An absent estimate is not a zero.'),
      studyVariables:variables,
      dataCollection:p('The review '+use+' the following source location: '+studySource+'. '+methods.dataCollection),
      ethicalConsiderations:p('The study '+use+' publicly available aggregate estimates '+main+'. No individual records '+(report?'were':'will be')+' accessed. Source attribution and confirmation of institutional and reuse requirements remain necessary. Public availability does not establish an ethics exemption.'),
      dissemination:p((report?'The supervisor and school are the intended recipients of this report.':'The findings will be presented to the supervisor and school for review.')+' A summary of the table, graph and limits of interpretation may be shared with nursing teams after institutional review.')
    };
  }
  const proposal={...shared,preliminaryPages:prelim,chapter1:chapter1(false),chapter3:chapter3(false),appendices:appendices(s,false)};
  const abstract=[
    'The study described '+data.first+', '+data.second+' and their annual difference '+context+'.',
    'A descriptive secondary analysis paired '+rows.length+' published annual records by year. The second estimate was subtracted from the first in percentage points.',
    findings.map(x=>x.summary).join(' '),
    findings[2].conclusion+' Nursing teams should examine both estimates alongside their difference. Aggregate figures cannot establish individual outcomes or the causes of change.'
  ].join('\n\n');
  const report={...shared,_annualSeries:data.series,
    preliminaryPages:{...prelim,acronyms:p(...data.acronyms.slice().sort()),abstract,
      dedication:p(data.dedication||'To the health workers who maintain and use public health records.'),
      acknowledgement:p('I acknowledge the organisations that published the annual estimates and the authors of the research reviewed. '+providersUsed+' assisted with drafting. The table, figure and differences were calculated from the published percentages.')},
    chapter1:chapter1(true),chapter3:chapter3(true),appendices:appendices(s,true),
    chapter4:{introduction:p('This chapter presents findings for '+rows.length+' annual records. Table 4A and Figure 4A show '+names[0]+' and '+names[1]+' in calendar order. The findings are presented by indicator, followed by their annual difference.'),
      demographicCharacteristics:p('Each record contains an estimate for both indicators for '+data.population+' in '+data.setting+'. All years from '+period+' were represented. The records contain no individual demographic information '+main+'.'),
      objectiveFindings:findings.map((v,i)=>h('4.2.'+(i+1)+' '+labels[i])+p(v.summary+' '+v.range+v.detail)).join('')+
        p('Source for Table 4A and Figure 4A: '+studySource+'. The differences were calculated from the published estimates.')},
    chapter5:{introduction:p('This chapter discusses the results in the order of the objectives. It presents recommendations, conclusions and implications for nursing practice.'),
      discussionOfFindings:findings.map((v,i)=>h('5.1.'+(i+1)+' '+labels[i])+p(v.summary+' '+v.range,cite(themes[i].at(-1)!)+' '+[practice.a,practice.b,practice.difference][i])).join(''),
      recommendations:p(practice.action,practice.district,practice.teaching),
      conclusions:p(...findings.map(v=>v.conclusion)),implicationsToNursingPractice:p(practice.implications)}
  };
  assertManuscriptExportable({title:data.title,type:'proposal',chapters:proposal});
  assertManuscriptExportable({title:data.title,type:'report',chapters:report});
  return {title:data.title,proposal,report};
}
