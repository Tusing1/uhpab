
import {
  AlignmentType,
  Document,
  HeadingLevel,
  LineRuleType,
  Packer,
  PageBreak,
  Paragraph,
  TextRun,
  Footer,
  PageNumber,
  NumberFormat,
  SectionType,
  ImageRun,
  VerticalAlignSection,
  TableOfContents,
  StyleLevel,
} from 'docx';
import { proposalStructure, reportStructure } from '@/data/uhpabGuidelines';
import { getAppendixSections, preliminaryKeys, legacySectionAliases } from '@/data/researchGuidelineRules';
import { chapterManuscriptBlocks, hasStructuredManuscriptContent } from '@/lib/chapterManuscriptDocx';
import { manuscriptReferenceLinks } from '@/lib/manuscriptCitationLinks';
import { extractResearchCitations, parseResearchReferences } from '@/lib/researchCitations';
import { assertResearchWordSize } from '@/lib/documentFilePolicy';
import {parseAppendixImages,prepareAppendixImage,resolveAppendixImages,type AppendixExportContext,type ExportMap} from '@/lib/appendixAssets';
import { researchTitlePageBlocks, savedResearchTitlePageBlocks } from '@/lib/researchTitlePage';
import { cleanManuscriptSection, sectionBodyTitle } from './manuscriptContent';
import { assertManuscriptExportable } from './manuscriptCorrection';
import { reportReview } from './resultReview';
import { studentPlan } from './studentPlan';
import JSZip from 'jszip';
import { compactWordContentsFields } from './manuscriptWordContents';

const packResearchWord = async (document: Document) => {
  const packed = await Packer.toBlob(document);
  const zip = await JSZip.loadAsync(await packed.arrayBuffer());
  const file = zip.file('word/document.xml');
  const xml = file ? await file.async('string') : '';
  if (!zip.file('[Content_Types].xml') || !zip.file('word/styles.xml') || !/<w:body[> ]/.test(xml)) {
    throw new Error('The manuscript package is incomplete. Keep your saved draft and retry the export.');
  }
  const compact = compactWordContentsFields(xml);
  if (!compact.includes('</w:body>') || !compact.includes('</w:document>') || !compact.includes('<w:sectPr')) {
    throw new Error('The manuscript layout could not be verified. Your saved text is unchanged.');
  }
  if (compact !== xml) zip.file('word/document.xml', compact);
  const blob = compact === xml ? packed : new Blob([await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' })], { type: packed.type });
  assertResearchWordSize(blob.size);
  return blob;
};

const getNestedValue = (source: any, path: string[]) => {
  let current = source;
  for (const key of path) {
    current = current?.[key];
  }
  return typeof current === 'string' ? current.trim() : '';
};

const contentAliases: Record<string, string[]> = {
  statementOfProblem: ['problemStatement'],
  generalObjective: ['purpose'],
  specificObjectives: ['objectives'],
  body: ['content', 'literatureReview'],
  dataManagement: ['dataAnalysis'],
  qualityControl: ['qualityAssurance'],
  definitions: ['operationalDefinitions', 'definitionOfTerms'],
  acronyms: ['listOfAcronyms'],
  demographicCharacteristics: ['demographics'],
  discussionOfFindings: ['discussion'],
  limitationsOfTheStudy: ['limitations'],
  implicationsToNursingPractice: ['implications'],
  ...legacySectionAliases,
};

const getTemplateContent = (projectData: any, path: string[]) => {
  const direct = getNestedValue(projectData?.chapters, path);
  if (direct) return direct;

  const section = path[0];
  const key = path[1];
  for (const alias of contentAliases[key] || []) {
    const aliasValue = getNestedValue(projectData?.chapters, [section, alias]);
    if (aliasValue) return aliasValue;
  }

  return '';
};

const textRun = (text: string, options: { bold?: boolean; italics?: boolean; size?: number } = {}) =>
  new TextRun({
    text,
    bold: options.bold,
    italics: options.italics,
    size: options.size ?? 24,
    font: 'Times New Roman',
    color: '000000',
  });

const paragraph = (
  text: string,
  options: {
    bold?: boolean;
    italics?: boolean;
    alignment?: typeof AlignmentType[keyof typeof AlignmentType];
    spacingAfter?: number;
    hanging?: boolean;
    singleSpaced?: boolean;
  } = {}
) =>
  new Paragraph({
    style: /^(?:Table|Figure|Picture)\s+\d+(?:\.\d+)*\s*[:.]/i.test(text) ? 'ResearchCaption' : undefined,
    alignment: options.alignment ?? AlignmentType.JUSTIFIED,
    widowControl: true,
    keepLines: !!options.hanging,
    indent: options.hanging ? { left: 720, hanging: 720 } : undefined,
    spacing: {
      after: options.spacingAfter ?? 120,
      line: options.singleSpaced ? 240 : 480,
      lineRule: LineRuleType.AUTO,
    },
    children: [textRun(text, { bold: options.bold, italics: options.italics })],
  });

const signingLines = () => ['Supervisor', 'Principal'].flatMap(role => [
  paragraph(role, {bold:true, alignment:AlignmentType.LEFT, spacingAfter:180}),
  paragraph('Name: ______________________________________________', {alignment:AlignmentType.LEFT}),
  paragraph('Signature: _______________________     Date: ______________', {alignment:AlignmentType.LEFT, spacingAfter:480}),
]);

const heading = (
  text: string,
  level: (typeof HeadingLevel)[keyof typeof HeadingLevel] = HeadingLevel.HEADING_1,
  alignment: typeof AlignmentType[keyof typeof AlignmentType] = level === HeadingLevel.HEADING_1 ? AlignmentType.CENTER : AlignmentType.LEFT,
  pageBreakBefore = false
) =>
  new Paragraph({
    heading: level,
    alignment,
    keepNext: true,
    keepLines: true,
    pageBreakBefore,
    spacing: { before: 240, after: 0, line: 480, lineRule: LineRuleType.AUTO },
    children: [textRun(text, { bold: true, size: 24 })],
  });

const pageBreak = () => new Paragraph({ children: [new PageBreak()] });
const newPageHeading = (text: string) => heading(text, HeadingLevel.HEADING_1, AlignmentType.CENTER, true);

const stripHtml = (html = '') =>
  html
    .replace(/<(?:p|div)\b[^>]*>/gi, '\n')
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<\/li>/gi, '\n')
    .replace(/<\/(h[1-6]|p|div|tr)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/td>\s*<td[^>]*>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const cleanExportText = (content = '') => {
  const plain = stripHtml(content)
    .replace(/^\s*#{1,6}\s*/gm, '')
    .replace(/\s+#{1,6}\s+/g, '\n')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[oaicite:\d+\]|\bturn\d+search\d+\b|contentReference|attributableIndex/gi, '')
    .replace(/\s+\[/g, ' [')
    .replace(/\n{3,}/g, '\n\n');

  return plain
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => {
      if (!line) return false;
      return true;
    })
    .join('\n\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
};

const contentOrPlaceholder = (content: string, placeholder: string) => {
  const cleaned = cleanExportText(content);
  const blocks = cleaned
    ? cleaned.split(/\n{2,}/).map((block) => block.trim()).filter(Boolean)
    : [`[[${placeholder}]]`];

  return blocks.map((block) => paragraph(block, { italics: !cleaned }));
};

// Only include fields printed in this export. Working notes, history, shared
// context and superseded aliases must never supply bibliography entries.
const manuscriptCitations = (projectData: any, type: 'proposal' | 'report', scope?: ChapterExportScope) => {
  const structure = type === 'report' ? reportStructure : proposalStructure;
  const pairs = new Map<string, ReturnType<typeof extractResearchCitations>[number]>();
  for (const [section, chapter] of Object.entries(structure)) {
    if (section === 'references' || (scope && section !== scope.chapterKey)) continue;
    for (const id of Object.keys(chapter.sections || {})) {
      if (id === 'researchObjectives' || (scope && !scope.sectionIds.includes(id))) continue;
      const text = cleanExportText(getTemplateContent(projectData,[section,id]));
      for (const citation of extractResearchCitations(text)) pairs.set(citation.key,citation);
    }
  }
  return [...pairs.values()];
};

const mergeReferenceEntries = (content: string, citations: ReturnType<typeof manuscriptCitations>) => {
  const entries = parseResearchReferences(cleanExportText(content));
  const keys = new Set(entries.map(entry=>entry.key));
  const reminders = citations.filter(pair=>!keys.has(pair.key))
    .map(pair=>'[[Missing reference for '+pair.author+', '+pair.year+'. Add the original publication before submission.]]');
  return entries.length || reminders.length ? [...entries.map(entry=>entry.text), ...reminders]
    : ['[[List all cited sources in APA 7th edition format.]]'];
};

const referenceContentOrPlaceholder = (content: string, citations: ReturnType<typeof manuscriptCitations>) => {
  const entries = mergeReferenceEntries(content, citations);
  const hasRealContent = Boolean(content || entries.some((entry) => !entry.includes('[[List all cited')));

  const references = manuscriptReferenceLinks(content);
  return entries.flatMap((entry) => references.some(reference => reference.text === entry.trim().replace(/\s+/g,' '))
    ? chapterManuscriptBlocks(`<p style="padding-left:36pt;text-indent:-36pt">${entry.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`, '', { references, bibliography: true })
    : [paragraph(entry, { italics: !hasRealContent || entry.includes('[['), hanging: true })]);
};

import { frameworkImage, readFramework } from './studyFramework';
import { analysisState, isSimulatedResponseData, managed } from './responseAnalysis';
import {profileSize,profileConflict} from './respondentProfile';
import {reviewedRecordCount} from './reportTransition';

function frameworkBlocks(project: any) {
  const data = readFramework(project.chapters?._conceptualFramework);
  if (!data.enabled) return [];
  const chapter = Object.values(project.chapters.chapter2 || {}).join(' ');
  const used = new Set(Array.from(chapter.matchAll(/Figure\s+2\.(\d+)\b/gi), m=>Number(m[1])));
  let n = 1;
  while (used.has(n)) n++;
  const caption = 'Figure 2.' + n + ': Conceptual framework';
  const image = frameworkImage(data);
  return [
    new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 180, line: 240 }, children: [
      new ImageRun({type:'png', data: Uint8Array.from(atob(image.url.split(',')[1]), c=>c.charCodeAt(0)),
        transformation: {width:image.width, height:image.height},
        altText:{ name:caption, title:caption, description:[data.factors,data.outcome,data.context].filter(Boolean).join('; ') } }),
    ] }),
    new Paragraph({style:'ResearchCaption',alignment:AlignmentType.CENTER,keepLines:true,spacing:{line:240,after:120},children:[textRun(caption,{bold:true})]}),
    ...data.explanation.trim().split(/\r?\n/).filter(Boolean).map(line=>paragraph(line)),
  ];
}

import { chartPng, resultData } from './resultPresentation';
import { objectiveDisplays } from './objectiveDisplays';
import { annualComparison, annualChart } from './annualComparison';
const tableFigureItems = (projectData: any) =>
  Array.isArray(projectData?.chapters?._tableFigureRegister)
    ? projectData.chapters._tableFigureRegister
    : [];

const listOfTablesPicturesFigures = (projectData: any) => {
  const items = tableFigureItems(projectData);
  if (!items.length) {
    return [paragraph('[[List tables, pictures, and figures with page numbers.]]', { italics: true })];
  }

  return items.map((item: any) => paragraph(`${item.number}: ${item.title} .......... [[page]]`));
};

// Interleave only generated, ordered objective blocks. Never guess the destination
// of a custom paragraph or move a table across an author's cross-reference.
function objectiveLayout(projectData:any,raw:string){
  const c=projectData.chapters;
  const items=tableFigureItems(projectData);
  if(!projectData.compactResults||c._annualSeries||!items.length||items.some((t:any)=>t.managedBy!==managed))return;
  const blocks=raw.trim().split(/(?=<p>\s*Objective \d+:)/i);
  const manuscript=Object.entries(c).filter(([k])=>/^chapter[1-5]$/.test(k)).map(([,v])=>stripHtml(JSON.stringify(v))).join(' ');
  const {combined,hidden}=objectiveDisplays(items,manuscript,true);
  const visible=items.filter((t:any)=>!hidden.has(t));
  if(blocks.length!==visible.length)return;
  const layout=new Map<string,{title:string;html:string}>();
  for(const [i,block] of blocks.entries()){
    const match=block.match(/^<p>\s*Objective (\d+):\s*([^<>]+)<\/p>\s*([\s\S]+)$/i);
    const item=visible[i];
    if(!match||Number(match[1])!==i+1||item.objectiveKey!=='objective'+(i+1)||!combined.has(item)||
      stripHtml(match[2])!==item.linkedObjective||/<(?:table|img|h\d)\b/i.test(match[3]))return;
    layout.set(item.objectiveKey,{title:'4.'+(i+2)+' '+stripHtml(match[2]),html:match[3]});
  }
  return layout;
}
const addRegisteredChapter4Assets = (children: Array<Paragraph | import('docx').Table>, projectData: any,layout?:ReturnType<typeof objectiveLayout>) => {
  const items = tableFigureItems(projectData).filter((item: any) => item.managedBy !== 'objective-findings-v1');
  const escape = (s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const series=projectData.chapters?._annualSeries;
  if(series){
    const {names,rows}=annualComparison(series);
    const label=names.join(' and ');
    const caption=(text:string,next=false)=>new Paragraph({style:'ResearchCaption',keepNext:next,children:[textRun(text,{bold:true})]});
    children.push(caption('Table 4A: Annual percentages for '+label,true),
      ...chapterManuscriptBlocks('<table><tr><th>Year</th><th>'+escape(names[0])+' (%)</th><th>'+escape(names[1])+' (%)</th><th>Gap (points)</th></tr>'+rows.map(r=>'<tr><td>'+r.year+'</td><td>'+r.a+'</td><td>'+r.b+'</td><td>'+r.gap+'</td></tr>').join('')+'</table>','',{preserveTableHeaders:true}),
      paragraph('Gap: first percentage minus second, in percentage points.'),
      new Paragraph({alignment:AlignmentType.CENTER,keepNext:true,children:[new ImageRun({type:'png',data:annualChart(series),transformation:{width:540,height:320},altText:{name:'Annual comparison',title:label,description:'Annual percentages in Table 4A'}})]}),
      caption('Figure 4A: Annual trends in '+label));
  }
  let previous = '';
  const manuscript = Object.entries(projectData.chapters || {}).filter(([key])=>/^chapter[1-5]$/.test(key))
    .map(([,chapter])=>stripHtml(JSON.stringify(chapter || {}))).join(' ');
  const {combined,hidden}=objectiveDisplays(items,manuscript,projectData.compactResults===true);
  const allCombined=items.every((item:any)=>hidden.has(item)||combined.has(item));
  const offset=profileSize(projectData.chapters)?1:0;
  let combinedNumber=offset;
  let tableNumber=offset;
  for(const item of items){
    if(hidden.has(item)) continue;
    const group = /^objective[1-9]$/.test(item.objectiveKey) ? 'Objective '+item.objectiveKey.slice(-1) : item.objectiveKey==='demographics'?'Demographic characteristics':'Additional results';
    if(group!==previous && !combined.has(item)) children.push(heading(group,HeadingLevel.HEADING_3));
    previous=group;
    const comparison=combined.get(item);
    if(comparison){
      const narrative=layout?.get(item.objectiveKey);
      if(narrative)children.push(heading(narrative.title,HeadingLevel.HEADING_2));
      const number=allCombined?'Table 4.'+(++combinedNumber):offset?'Table 4.'+(++tableNumber):item.number;
      const title=number+': '+group+' responses by measure';
      children.push(new Paragraph({style:'ResearchCaption',keepNext:true,children:[textRun(title,{bold:true})]}));
      const row=(cells:string[],tag:string)=>'<tr>'+cells.map(cell=>'<'+tag+'>'+escape(cell)+'</'+tag+'>').join('')+'</tr>';
      children.push(...chapterManuscriptBlocks('<table>'+row(comparison.headers,'th')+comparison.rows.map(r=>row(r,'td')).join('')+'</table>','',{preserveTableHeaders:true}));
      if(narrative)children.push(...chapterManuscriptBlocks(narrative.html,'',{references:manuscriptReferenceLinks(projectData.chapters.references?.content||'')}));
      else children.push(paragraph('Each percentage uses the valid responses for that row. The denominators are not added across measures.'));
      for(const note of comparison.notes){
        const missing=note.match(/^(\w+): (\d+) missing out of \d+\.$/);
        if(narrative&&missing&&stripHtml(narrative.html).split('\n').some(line=>
          line.startsWith(missing[1]+': ')&&line.includes('Exclusions: '+missing[2]+' missing.')))continue;
        children.push(paragraph(note));
      }
      continue;
    }
    const caption = (offset&&item.type==='Table'?'Table 4.'+(++tableNumber):item.number)+': '+item.title;
    const chart = item.type==='Figure' && ['pie','bar'].includes(item.chartType) && Array.isArray(item.rows) && item.rows.length>0;
    const label = new Paragraph({style:'ResearchCaption',keepNext:!chart,keepLines:true,alignment:AlignmentType.CENTER,children:[textRun(caption,{bold:true})]});
    if(!chart) children.push(label);
    if(Array.isArray(item.rows)&&item.rows.length){
      const rows=resultData(item.rows);
      if(!rows.length) throw Error('Check category labels and counts for '+item.number+' before export.');
      if(chart){
        children.push(new Paragraph({alignment:AlignmentType.CENTER,keepNext:true,spacing:{line:240},children:[new ImageRun({
          type:'png',data:chartPng(rows,item.chartType==='pie'),transformation:{width:540,height:324},
          altText:{name:item.number,title:caption,description:rows.map(r=>r.label+': '+r.frequency+' ('+r.percentage+'%)').join('; ')}
        })]}), label);
      } else {
        const total=rows.reduce((n,r)=>n+r.frequency,0);
        const body=rows.map(r=>'<tr><td>'+escape(r.label)+'</td><td>'+r.frequency+'</td><td>'+r.percentage+'%</td></tr>').join('');
        children.push(...chapterManuscriptBlocks('<table><tr><th>Category</th><th>Frequency</th><th>Percentage</th></tr>'+body+'<tr><td>Total</td><td>'+total+'</td><td>100%</td></tr></table>', '', {preserveTableHeaders:true}));
      }
    } else if(item.managedBy===managed) {
      children.push(...chapterManuscriptBlocks('<table><tr><th>Measure</th><th>Descriptive statistics</th></tr><tr><td>'+escape(item.code)+'</td><td>'+escape(item.note)+'</td></tr></table>','',{preserveTableHeaders:true}));
      continue;
    } else if(item.imageName) children.push(paragraph('[[Insert uploaded image/result: '+item.imageName+']]',{italics:true}));
    const inNarrative=item.managedBy===managed && stripHtml(projectData.chapters.chapter4?.objectiveFindings || '').includes(item.note);
    if(item.note && !inNarrative && !(item.tableId && items.some((t:any)=>t.id===item.tableId)))children.push(paragraph(item.note));
  }
};

const cleanTitle = (title?: string) => (title || 'RESEARCH TITLE').trim().toUpperCase();


const addSection = (children: Array<Paragraph | import('docx').Table>, projectData: any, title: string, path: string[], placeholderText: string, structuredSections: readonly string[] = []) => {
  const displayTitle = path[0]==='chapter4' && path[1]==='objectiveFindings' && /4\.x/i.test(title)
    ? '4.2 Findings by research objective' : sectionBodyTitle(title, path[0], path[1]);
  const cleaned = cleanManuscriptSection(getTemplateContent(projectData, path), title, path[0], path[1]);
  if (cleaned.problems.length) throw new Error(`${title}: ${cleaned.problems[0].message}`);
  const rawContent = cleaned.html;
  const findings=path[0]==='chapter4' && path[1]==='objectiveFindings';
  const layout=findings?objectiveLayout(projectData,rawContent):undefined;
  if(layout)return addRegisteredChapter4Assets(children,projectData,layout);
  children.push(heading(displayTitle, HeadingLevel.HEADING_2));
  const references = manuscriptReferenceLinks(getNestedValue(projectData?.chapters, ['references', 'content']));
  const tableLabel=path[0]==='chapter3' && path[1]==='studyVariables' ? 'Table 3.1: Study variables and measurements'
    : path[0]==='chapter3' && path[1]==='dataPresentation' ? 'Table 3.2: Presentation of findings by objective' : undefined;
  if (path[1]==='scope' || references.length || structuredSections.includes(path.join('.')) || hasStructuredManuscriptContent(rawContent)) children.push(...chapterManuscriptBlocks(rawContent, placeholderText, { preserveTableHeaders: true, references, tableLabel }));
  else if (path[0] === 'chapter4' && path[1] === 'objectiveFindings' && projectData?.chapters?._objectiveFindings?.publication) children.push(...chapterManuscriptBlocks(rawContent, placeholderText));
  else children.push(...contentOrPlaceholder(rawContent, placeholderText));
  if(findings)addRegisteredChapter4Assets(children,projectData);
};

export type ChapterExportScope = { chapterKey: 'chapter1' | 'chapter2' | 'chapter3' | 'chapter4' | 'chapter5'; sectionIds: string[] };

export const buildTemplateDocx = async (projectType: 'proposal' | 'report', projectData: any, scope?: ChapterExportScope, attachmentContext?:AppendixExportContext, options: { structuredSections?: readonly string[]; exportMap?:ExportMap } = {}) => {
  if(projectType==='report'&&(!scope||scope.chapterKey==='chapter4')&&profileSize(projectData.chapters||{})){
    const c=projectData.chapters;
    const conflict=profileConflict(c);
    if(conflict)throw Error(conflict);
    const n=reviewedRecordCount(c);
    if(n&&n!==profileSize(c))throw Error('Section 4.1 no longer matches the reviewed record count. Reconcile the demographic table before export.');
  }
  if ((!scope||scope.chapterKey==='chapter4'||scope.chapterKey==='chapter5') && projectType==='report' && analysisState(projectData.chapters || {})==='stale')
    throw Error('The response analysis is out of date. Recheck your original file in Chapter Four before exporting the report.');
  if (!scope) assertManuscriptExportable({ ...projectData, type: projectType });
  if (!scope && projectType === 'report' && projectData.reviewCopy !== true) {
    const {reason} = reportReview(studentPlan(projectData, 'report'), projectData.chapters || {}, projectData.title);
    if (reason && projectData.reviewCopy === false) throw Error(reason + ' Choose a review copy instead.');
    // Legacy callers that omit the copy type must never receive a restricted award copy.
    if (reason) projectData = {...projectData, reviewCopy:true};
  }
  if (import.meta.env?.DEV && projectType === 'report' && !scope && projectData?.chapters?._objectiveFindings) {
    const { inspectFindingsPublication } = await import('@/lib/researchWorkspace/objectiveFindings');
    if ((await inspectFindingsPublication(projectData)).status !== 'current') throw new Error('Preview and confirm the current objective findings before exporting this report. The saved manuscript has not been changed.');
  }
  const structure = projectType === 'report' ? reportStructure : proposalStructure;
  const simulated = isSimulatedResponseData(projectData.chapters || {}, projectData.title);
  const simulationNotice = 'SIMULATED DATA ONLY';
  if (scope) {
    const chapter = structure[scope.chapterKey];
    const selected = Object.entries(chapter?.sections || {}).filter(([id]) => scope.sectionIds.includes(id));
    if (!selected.length) throw new Error('Choose at least one valid chapter section to download.');
    const children: Array<Paragraph | import('docx').Table> = [heading(chapter.title)];
    if (simulated) children.push(paragraph(simulationNotice, {bold:true, alignment:AlignmentType.CENTER}));
    for (const [id, section] of selected) {
      if (id === 'generalObjective' && !scope.sectionIds.includes('researchObjectives')) children.push(heading('1.3 Research Objectives', HeadingLevel.HEADING_2));
      addSection(children, projectData, section.title, [scope.chapterKey, id], section.description, options.structuredSections);
      if (scope.chapterKey === 'chapter2' && id === 'body') children.push(...frameworkBlocks(projectData));
    }
    const references = getNestedValue(projectData?.chapters, ['references', 'content']);
    const citations = manuscriptCitations(projectData, projectType, scope);
    const relevant = scope.chapterKey==='chapter4'||scope.chapterKey==='chapter5'
      ? parseResearchReferences(cleanExportText(references || '')).filter(entry=>citations.some(c=>c.key===entry.key)).map(entry=>entry.text).join('\n\n')
      : references;
    if (relevant || citations.length) children.push(newPageHeading('REFERENCES'), ...referenceContentOrPlaceholder(relevant, citations));
    return packResearchWord(new Document({
      styles: { default: { document: { run: { font: 'Times New Roman', size: 24 }, paragraph: { spacing: { line: 480, after: 0 } } } } },
      sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 }, pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL } } },
        footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], font: 'Times New Roman', size: 24 })] })] }) }, children }],
    }));
  }
  const appendixImages=await resolveAppendixImages(projectData?.chapters?._appendixAttachments,Object.keys(getAppendixSections(projectType)),attachmentContext);
  if(options.exportMap){
    if(!attachmentContext || appendixImages.some(image=>image.reference.appendixKey==='maps'))
      throw Error('Open a project without an existing map attachment to add an export map.');
    const caption=options.exportMap.caption.trim();
    if(!caption)throw Error('Provide the map caption and source before downloading.');
    const {reference,asset}=await prepareAppendixImage(options.exportMap.file,attachmentContext,'maps');
    reference.caption=caption;
    parseAppendixImages([...appendixImages.map(image=>image.reference),reference]);
    appendixImages.push({reference,bytes:new Uint8Array(await asset.file.arrayBuffer())});
  }
  const student = projectData?.student || {};
  const title = cleanTitle(projectData?.title || student.researchTopic);
  const name = student.name || '[[Candidate name]]';
  // Preserve validated saved edits, but never import raw cover formatting or legacy pages.
  // Native vertical justification spreads the blocks without fixed blank lines.
  const coverBlocks = projectData.reviewCopy === true ? [
    { lines: [title.toUpperCase()], bold: true },
    { lines: ['RESEARCH '+projectType.toUpperCase()] },
    { lines: ['REVIEW COPY', 'NOT SUBMITTED FOR AN AWARD'] },
    { lines: [new Date().toLocaleString('en-GB',{month:'long',year:'numeric',timeZone:'Africa/Kampala'}).toUpperCase()] }
  ] : savedResearchTitlePageBlocks(projectType, getTemplateContent(projectData, ['preliminaryPages', 'titlePage']))
    ?? researchTitlePageBlocks(projectType, title, student);
  // The PDF renderer requires exactly four cover blocks, including on review copies.
  const cover = coverBlocks.map((block, blockIndex) => new Paragraph({
    alignment: AlignmentType.CENTER,
    keepLines: true,
    spacing: { before: 0, after: 0, line: 480, lineRule: LineRuleType.AUTO },
    children: (simulated && blockIndex===0 && !block.lines.some(line=>/SIMULATED DATA ONLY/i.test(line))
      ? [simulationNotice,...block.lines] : block.lines).flatMap((line, index) => [
      ...(index ? [new TextRun({ break: 1 })] : []),
      textRun(line, { bold: block.bold }),
    ]),
  }));
  const prelim: Array<Paragraph | TableOfContents> = [];
  for (const key of preliminaryKeys(projectType).filter(key => key !== 'titlePage')) {
    const section = structure.preliminaryPages.sections[key];
    prelim.push(heading(section.title.replace(/^[ivx]+\.\s*/i, '').toUpperCase(), HeadingLevel.HEADING_1, AlignmentType.CENTER, prelim.length > 0));
    const saved = getTemplateContent(projectData, ['preliminaryPages', key]);
    if(projectData.reviewCopy === true && (key==='declaration'||key==='approval')) {
      prelim.push(paragraph(key==='declaration'?'This working manuscript is provided for review. No signed candidate declaration is included.':'No supervisor endorsement, institutional permission or ethical clearance is certified by this review copy.'));
      if(key==='approval') prelim.push(...signingLines());
    }
    else if (key === 'tableOfContents') prelim.push(new TableOfContents('', { hyperlink: true, headingStyleRange: '1-3' }));
    else if (key === 'listOfTables') {
      const hasCaptions = !!projectData.chapters?._annualSeries || readFramework(projectData.chapters?._conceptualFramework).enabled || tableFigureItems(projectData).length > 0 || appendixImages.length > 0 || Object.entries(projectData?.chapters || {})
        .filter(([chapter]) => /^chapter[1-5]$/.test(chapter) || chapter === 'appendices')
        .some(([, content]) => Object.values(content || {}).some(value => typeof value === 'string'
          && /^(?:Table|Figure|Picture)\s+\d+(?:\.\d+)*\s*[:.]/im.test(stripHtml(value))));
      const {chapter3,appendices}=projectData.chapters||{};
      const recordTables=[chapter3?.studyVariables,chapter3?.dataPresentation,appendices?.tools,appendices?.ethicalRequirements,appendices?.budget,appendices?.workPlan].some(value=>typeof value==='string' && /<table\b/i.test(value));
      if (hasCaptions || recordTables) prelim.push(new TableOfContents('', { hyperlink: true, stylesWithLevels: [new StyleLevel('ResearchCaption', 1)] }));
      else if (saved) prelim.push(...contentOrPlaceholder(saved, section.description));
      else if(projectData.reviewCopy===true)prelim.push(paragraph('No captioned tables, figures or pictures were identified.',{italics:true}));
      else prelim.push(...listOfTablesPicturesFigures(projectData));
    }
    else if (key === 'abstract') {
      const body = cleanExportText(saved) || '[[Complete the report, then summarise background/purpose, methodology, objective-based findings, conclusions, recommendations and health profession implications in no more than 300 words. No citations.]]';
      prelim.push(paragraph(body, { singleSpaced: true, italics: !saved }));
    } else if (saved && /acronym|abbreviation/i.test(key)) {
      prelim.push(...cleanExportText(saved).split(/\n+/).filter(Boolean).map(value => {
        const colon = value.indexOf(':');
        return new Paragraph({ alignment: AlignmentType.LEFT, spacing: { line: 480, after: 120 }, children: colon > 0 && colon < 80
          ? [textRun(value.slice(0, colon), { bold: true }), textRun(value.slice(colon))] : [textRun(value)] });
      }));
    } else if (saved) prelim.push(...contentOrPlaceholder(saved, section.description));
    else if (key === 'declaration') prelim.push(paragraph(`I, ${name}, declare that this research ${projectType} entitled "${title}" is my original work and has not been submitted elsewhere for an academic award.`), paragraph('Signature: __________________ Date: __________________'));
    else if (key === 'approval') {
      if (student.schoolName?.trim()) prelim.push(paragraph(student.schoolName.trim(), {alignment:AlignmentType.CENTER, bold:true}));
      prelim.push(paragraph('For completion by the authorised supervisor and principal after review of this research ' + projectType + '.', {spacingAfter:480}), ...signingLines());
    }
    else if(projectData.reviewCopy===true)prelim.push(paragraph('Not supplied for this review.',{italics:true}));
    else prelim.push(...contentOrPlaceholder('', section.description));
  }
  const main: Array<Paragraph | import('docx').Table> = [];
  for (const [key, chapter] of Object.entries(structure).filter(([key]) => /^chapter[1-5]$/.test(key))) {
    main.push(heading(chapter.title, HeadingLevel.HEADING_1, AlignmentType.CENTER, main.length > 0));
    for (const [field, section] of Object.entries(chapter.sections || {})) {
      if (field === 'researchObjectives') main.push(heading(section.title, HeadingLevel.HEADING_2));
      else addSection(main, projectData, field==='demographicCharacteristics' && projectData.chapters?._publishedData ? '4.1 Characteristics of the records' : section.title, [key, field], section.description, options.structuredSections);
    }
    if (key === 'chapter2') main.push(...frameworkBlocks(projectData));
  }
  const savedReferences = getNestedValue(projectData?.chapters, ['references', 'content']);
  const citations = manuscriptCitations(projectData,projectType);
  const structured = options.structuredSections?.includes('references.content') || hasStructuredManuscriptContent(savedReferences);
  main.push(newPageHeading('REFERENCES'));
  if (structured && savedReferences.trim()) {
    main.push(...chapterManuscriptBlocks(savedReferences, 'Add references.', { preserveTableHeaders: true, references: manuscriptReferenceLinks(savedReferences), bibliography: true }));
    const reminders = mergeReferenceEntries(savedReferences, citations).filter(entry => entry.startsWith('[[Missing reference for '));
    for (const reminder of reminders) main.push(paragraph(reminder,{italics:true,hanging:true}));
  } else main.push(...referenceContentOrPlaceholder(savedReferences,citations));
  main.push(newPageHeading('APPENDICES'));
  const pendingAppendices:Paragraph[]=[];
  for (const [key, section] of Object.entries(getAppendixSections(projectType))) {
    let saved = getTemplateContent(projectData, ['appendices', key]);
    if(key === 'tools' && !saved) saved = projectData?.chapters?._studyContext?._toolsAppendix || '';
    if (key === 'ethicalRequirements' && !saved) saved = ['consentForm', 'approvalLetters', 'introductionLetter', 'schoolApprovals'].map(field => getNestedValue(projectData?.chapters, ['appendices', field])).filter(Boolean).join('\n\n');
    const cleaned = cleanManuscriptSection(saved, section.title, 'appendices', key);
    if (cleaned.problems.length) throw new Error(`${section.title}: ${cleaned.problems[0].message}`);
    saved = cleaned.html;
    if(!saved.trim() && projectData.reviewCopy===true){
      const attached=appendixImages.some(image=>image.reference.appendixKey===key);
      if(!attached){
        pendingAppendices.push(paragraph(section.title+': '+(key==='similarityReport'
          ?'No provider report was supplied. Similarity has not been verified.'
          :'Not supplied for this review.'),{italics:true}));
        continue;
      }
    }
    const labels:Record<string,string>={tools:'Table A{n}: Data collection sheet',ethicalRequirements:'Table B{n}: Ethical requirements',budget:'Table F{n}: Proposed budget',workPlan:'Table G{n}: Work plan'};
    const tableLabel=projectData.chapters?._publishedData && key==='tools' ? 'Table A' : labels[key];
    main.push(heading(section.title, HeadingLevel.HEADING_2, AlignmentType.LEFT, (key==='maps' && !!options.exportMap) || !!saved && ['ethicalRequirements','informationSheets','budget','workPlan'].includes(key)), ...(!saved.trim()&&appendixImages.some(image=>image.reference.appendixKey===key)?[]:options.structuredSections?.includes(`appendices.${key}`) || hasStructuredManuscriptContent(saved) ? chapterManuscriptBlocks(saved, section.description, { preserveTableHeaders: true, instrument:key==='tools',tableLabel }) : contentOrPlaceholder(saved, section.description)));
    for(const [index,image] of appendixImages.filter(image=>image.reference.appendixKey===key).entries()){
      const ref=image.reference,scale=Math.min(1,600/ref.width,(key==='maps' && saved ? 420 : 600)/ref.height),caption=ref.caption||`Image ${index+1}`;
      main.push(new Paragraph({alignment:AlignmentType.CENTER,keepNext:true,spacing:{line:240,before:160,after:120},children:[new ImageRun({type:ref.mimeType==='image/png'?'png':'jpg',data:image.bytes,transformation:{width:ref.width*scale,height:ref.height*scale},altText:{name:ref.id,title:caption,description:caption}})]}),new Paragraph({style:'ResearchCaption',alignment:AlignmentType.CENTER,keepLines:true,spacing:{line:480,after:160},children:[textRun(caption)]}));
    }
  }
  const footer = () => new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], font: 'Times New Roman', size: 24 })] })] });
  const page = { size: { width: 11906, height: 16838 }, margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } };
  if(pendingAppendices.length)main.push(heading('Pending review documents',HeadingLevel.HEADING_2),...pendingAppendices);
  const doc = new Document({
    compatibility: { doNotExpandShiftReturn: true },
    features: { updateFields: true },
    styles: {
      default: { document: { run: { font: 'Times New Roman', size: 24 }, paragraph: { spacing: { line: 480, after: 0 } } } },
      paragraphStyles: ['ResearchCaption', 'TOC1', 'TOC2', 'TOC3'].map(id => ({
        id, name: id.replace(/^TOC/, 'toc '), basedOn: 'Normal',
        run: { font: 'Times New Roman', size: 24, color: '000000' },
        paragraph: { spacing: { line: id.startsWith('TOC') ? 360 : 480, after: 0 } },
      })),
    },
    sections: [
      { properties: { page, verticalAlign: VerticalAlignSection.BOTH }, children: cover },
      { properties: { type: SectionType.NEXT_PAGE, verticalAlign: VerticalAlignSection.TOP, page: { ...page, pageNumbers: { start: 1, formatType: NumberFormat.LOWER_ROMAN } } }, footers: { default: footer() }, children: prelim },
      { properties: { type: SectionType.NEXT_PAGE, verticalAlign: VerticalAlignSection.TOP, page: { ...page, pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL } } }, footers: { default: footer() }, children: main },
    ],
  });
  return packResearchWord(doc);
};

/**
 * Generate a downloadable report for a project
 */
export async function generateReport(
  projectId: string,
  userId: string,
  projectType: 'proposal' | 'report',
  format: 'pdf' | 'docx' | 'doc' = 'docx',
  projectData?: any,
  onProgress?: (message: string) => void,
  exportMap?:ExportMap
): Promise<{ url: string; format: string; warnings?:string[] }> {
  if (format !== 'docx' && format !== 'pdf') throw new Error('Choose PDF or editable DOCX.');
  const blob = await buildTemplateDocx(projectType, projectData, undefined, {ownerId:userId,projectId},{exportMap});
  if (format === 'pdf') {
    const { createManuscriptPdf } = await import('./manuscriptPdf');
    const { renderedGuidance } = await import('./renderedGuidance');
    let warnings:string[]=[];
    const pdf = await createManuscriptPdf(blob, projectData?.title || 'Research manuscript', onProgress,
      (model,result)=>{ warnings=renderedGuidance(projectType,model,result); });
    return { url: URL.createObjectURL(pdf), format: 'pdf', warnings };
  }
  const opening=projectData?.chapters?.chapter2?.introduction;
  if(typeof opening==='string' && opening.trim()){
    const { checkOpeningLength, overHalfPage, checkManually } = await import('./openingLength');
    const fit=await checkOpeningLength(opening);
    if(fit!=='fits') return {url:URL.createObjectURL(blob),format:'docx',warnings:[fit==='over'?overHalfPage:checkManually]};
  }
  return { url: URL.createObjectURL(blob), format: 'docx' };
}
