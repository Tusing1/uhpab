import { pilotTopics } from './practicePilot';

// Public reading lists only. Fetch current records and validate every finding at run time.
const readingLists = [
  "39237982 39502813 39293424 39446802 43169427 42827932 40460812 42441007 41362883 42950071 40160927 42964875 42180494 41460499 42866903 40814898 42507443 41387874 40745329 39626278 39744350 38974303 37640292 41814219 42454539 41547854",
  "37524555 39516857 35202413 42351028 41926424 42936268 41179546 40611361 42870984 41973714 42416026 43056732 43051867 41112169 42260423 43109474 43159437 43104426 42805299 42257132 43077429 42610364 42605376 42228740 42928883 41734177",
  "40901840 39740540 41774539 42082962 42758761 42052441 42694566 41699516 42635562 41948311 43040304 41456575 41945595 41697132 42228624 42691425 42064704 41416209 41214745 40860641 39854583 39723203 39252051 42479948 43086849 42560633"
];
export const practicePlans=[
  ['Self-reported hand hygiene practices and barriers among nurses at a selected hospital in Kampala, Uganda','nurses providing direct inpatient care','hand hygiene before every patient contact on the last shift','difficulty with hand hygiene due to lack of water during the last shift',
  'Did you clean your hands before every patient contact on your last shift?','Did a lack of water make hand hygiene difficult during your last shift?','Diploma in Nursing'],
  ['Timing of antenatal care attendance and reported barriers among postnatal women at a selected hospital in Lira City, Uganda','women attending postnatal care within six weeks of delivery','first antenatal care attendance by 12 completed weeks','transport cost barriers to antenatal care attendance',
  'Did you attend your first antenatal care visit by 12 completed weeks in your most recent pregnancy?','Did transport costs make attending antenatal care difficult during your most recent pregnancy?','Diploma in Midwifery'],
  ['Knowledge and practices regarding cervical cancer screening among women aged 30 to 49 at a selected hospital in Wakiso District, Uganda','women aged 30 to 49 attending outpatient services','knowledge of cervical cancer screening before symptoms appear','ever having undergone cervical cancer screening',
  'Can women undergo cervical cancer screening without symptoms?','Have you ever undergone cervical cancer screening?','Diploma in Nursing']
].map(([title,group,a,b,q1,q2,course],i)=>{
 const place=title.slice(title.indexOf('at a selected'));
 const objectives=[a,b].map((v,j)=>'To determine the proportion of '+group+' reporting '+v+' '+place+' in March 2027.');
 const questions=[a,b].map(v=>'What proportion of '+group+' report '+v+' '+place+' in March 2027?');
 const generalObjective='To describe '+title.replace(/^./,s=>s.toLowerCase())+' in March 2027.';
 const boundary=[
   'A1 concerns every contact on the last shift, not usual or observed compliance. B1 measures perceived difficulty, not water supply. No shift-level or ward-level association can be inferred.',
   'A1 concerns first attendance by the stated threshold; a negative answer cannot distinguish later first attendance from no attendance. B1 asks about transport costs, not journey time. The two results do not establish whether costs delayed attendance.',
   'A1 records recognition of screening without symptoms, not comprehensive knowledge. B1 refers to screening at any time and at any site, not uptake during the survey month. Neither response shows that knowledge led to screening.'
 ][i];
 const notes=[course+'. '+generalObjective,...objectives,...questions,boundary,
 'Proposed period January to May 2027; March survey. Site identity withheld for a training exercise. No facility statistics or permissions available. Single-site descriptive cross-sectional anonymous paper survey. Eligible adults aged 18 or more in the stated group in March; avoid duplicate enrolment and exclude those too ill to participate. Invite all eligible individuals on the study service schedule in March once, expected frame 30 for planning only. Census of this accessible group for feasibility, not a representative population estimate. No causal analysis.',
 'One analyst code per form. D1 age band '+(i===2?'30-39 or 40-49':'18-29 or 30 and above')+'. A1 '+q1+' B1 '+q2+' Exactly three coded questions including D1. A1 and B1 both yes or no, A1 for objective one and B1 for objective two. Code yes=1 no=2, blank missing, use valid responses per question, report missing separately, no composite scores. No direct observations or clinical outcomes.',
 'English, five minute self-completion in private; no names. Pilot with three adults outside the study site after permission; no tool validation yet. Researcher to lock paper forms and password protect coded data, retention subject to institutional review. Supervisor and site permission pending. Contacts to be confirmed before use. Voluntary, skip questions or withdraw until anonymous submission. No incentives. No actual fieldwork.'].join('\n');
 return {boundary,name:pilotTopics[i],ids:readingLists[i].split(' '),bands:i===2?['30-39','40-49']:['18-29','30 and above'],yes:[ [17,9],[12,15],[20,8] ][i],title,group,objectives,questions,generalObjective,notes,q1,q2,course};
});


export type PracticePlan=typeof practicePlans[number];

// Separate consent and eligibility from the anonymous respondent sheet.
export function fieldPages(t:PracticePlan){
  const items=[['D1','Which age group are you in?',...t.bands],['A1',t.q1,'Yes','No'],['B1',t.q2,'Yes','No']];
  const rows=items.map(([code,prompt,...answers])=>'<tr><td>'+code+'</td><td>'+prompt+'</td><td>'+answers.map(a=>'[ ] '+a).join('<br>')+'</td></tr>').join('');
  return {
    tools:'<h3>Anonymous questionnaire</h3><p>Training copy only. Do not write your name. Tick one box per question. You may leave any answer blank. Allow about five minutes.</p>'+
      '<table><thead><tr><th>Item</th><th>Question</th><th>Tick one</th></tr></thead><tbody>'+rows+'</tbody></table>'+
      '<p>Return the sheet folded. Thank you for your time.</p>'+
      '<h3>Analyst key: keep separate</h3><p>Assign one anonymous record number per form. Do not attach the consent sheet.</p>'+
      '<p>'+t.boundary+'</p>'+
      '<p>D1: record the selected age band in years. Summarise separately from the objective measures.</p>'+
      '<p>A1: objective one. B1: objective two. Code Yes as 1 and No as 2. Count blanks separately. Divide affirmative answers by valid answers for that item only. With no valid answers, leave the percentage unreported. Do not combine items into a score.</p>',
    informationSheets:'<p>Practice only. This form must not be distributed until permissions and contacts are confirmed.</p>'+
      '<p>We plan to invite '+t.group+' to take part in a study. '+t.generalObjective.replace(/^To describe/,'We want to describe')+'</p>'+
      '<p>You would answer three questions in private in about five minutes. Some questions may feel uncomfortable. There is no payment or promised benefit. Saying no will not affect your care or work. You may skip questions or stop before handing in the form. After that, we cannot identify and remove your answers.</p>'+
      '<p>No names are requested. The researcher will lock the forms, protect the data with a password and report grouped findings. Storage duration and independent contacts for questions or concerns must be confirmed before invitations.</p>',
    ethicalRequirements:'<h3>Consent form: unsigned example</h3><p>I have read the information, had the opportunity to ask questions and understand that I can decline or stop before handing in my answers. I agree to take part voluntarily.</p><p>Signature: ____________________    Date: ______________</p>'+
      '<p>Eligibility: '+t.group+'. Confirm age of at least 18 years and attendance or duty during March 2027. Do not record names on the questionnaire. Check that a respondent can answer privately and can decline without pressure.</p>'+
      '<p>Pilot review: ask volunteers to explain each question in their own words. Check response options, time taken and unanswered items. Discuss revisions with the supervisor before use. Exclude pilot forms from the study dataset.</p>'+
      '<h3>Researcher checklist</h3><p>Confirm all required permissions, review the retention plan and provide contact details before the pilot. Avoid repeat enrolment and exclude anyone too unwell to participate. Keep signed forms separate.</p><p>No approval or consent has been obtained for this exercise.</p>'
  };
}
