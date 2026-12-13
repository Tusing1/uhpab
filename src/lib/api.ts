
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
import { hasReadableResearchReference, parseResearchReferences } from '@/lib/researchCitations';
import { assertResearchWordSize } from '@/lib/documentFilePolicy';
import {resolveAppendixImages,type AppendixExportContext} from '@/lib/appendixAssets';
import { researchTitlePageBlocks, savedResearchTitlePageBlocks } from '@/lib/researchTitlePage';
import { cleanManuscriptSection, sectionBodyTitle } from './manuscriptContent';
import { assertManuscriptExportable } from './manuscriptCorrection';
import JSZip from 'jszip';
import { compactWordContentsFields } from './manuscriptWordContents';

const packResearchWord = async (document: Document) => {
  const packed = await Packer.toBlob(document);
  const zip = await JSZip.loadAsync(await packed.arrayBuffer());
  const file = zip.file('word/document.xml');
  const xml = file ? await file.async('string') : '';
  const compact = compactWordContentsFields(xml);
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
    indent: options.hanging ? { left: 720, hanging: 720 } : undefined,
    spacing: {
      after: options.spacingAfter ?? 120,
      line: options.singleSpaced ? 240 : 480,
      lineRule: LineRuleType.AUTO,
    },
    children: [textRun(text, { bold: options.bold, italics: options.italics })],
  });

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

type CitationPair = {
  author: string;
  year: string;
  key: string;
};

const normalizeCitationAuthor = (author = '') => {
  const cleaned = author
    .replace(/^The\s+(?=World Health Organization\b|Ministry of Health\b)/i, '')
    .replace(/\[[^\]]+\]/g, '')
    .replace(/\bet\s+al\.?/gi, 'et al.')
    .replace(/\s*&\s*/g, ' and ')
    .replace(/\s+/g, ' ')
    .replace(/^[,;\s]+|[,;\s]+$/g, '')
    .trim();

  const aliases: Record<string, string> = {
    who: 'World Health Organization',
    moh: 'Ministry of Health',
    cdc: 'Centers for Disease Control and Prevention',
    iarc: 'International Agency for Research on Cancer',
  };
  return aliases[cleaned.toLowerCase()] || cleaned;
};

const makeCitationKey = (author: string, year: string) =>
  `${normalizeCitationAuthor(author).replace(/\bet\s+al\.$/i, '').trim()} ${year}`.trim();

const extractCitationPairs = (text = ''): CitationPair[] => {
  const pairs = new Map<string, CitationPair>();
  const clean = cleanExportText(text).replace(/\s+/g, ' ');

  const addPair = (author: string, year: string) => {
    const normalizedAuthor = normalizeCitationAuthor(author);
    const normalizedYear = year.trim();
    if (!normalizedAuthor || !/^(?:19|20)\d{2}[a-z]?$/.test(normalizedYear)) return;
    const key = makeCitationKey(normalizedAuthor, normalizedYear);
    if (!pairs.has(key.toLowerCase())) {
      pairs.set(key.toLowerCase(), { author: normalizedAuthor, year: normalizedYear, key });
    }
  };

  const parenthetical = /\(([^()]*?(?:19|20)\d{2}[a-z]?[^()]*)\)/g;
  let match: RegExpExecArray | null;
  while ((match = parenthetical.exec(clean))) {
    match[1].split(';').forEach((segment) => {
      const year = segment.match(/\b(?:19|20)\d{2}[a-z]?\b/)?.[0];
      if (!year) return;
      const author = segment
        .slice(0, segment.indexOf(year))
        .replace(/,\s*$/g, '')
        .trim();
      addPair(author, year);
    });
  }

  const narrative = /\b([A-Z][A-Za-z'’/-]+(?:\s+(?:et\s+al\.?|and|&|of|the|for|on|[A-Z][A-Za-z'’/-]+)){0,8})\s+\(((?:19|20)\d{2}[a-z]?)\)/g;
  while ((match = narrative.exec(clean))) {
    addPair(match[1], match[2]);
  }

  return Array.from(pairs.values()).sort((a, b) => a.author.localeCompare(b.author));
};

const collectProjectCitationText = (projectData: any) =>
  Object.entries(projectData?.chapters || {})
    .filter(([section]) => section !== 'references')
    .flatMap(([, sectionData]) =>
      Object.values(sectionData || {}).filter((value) => typeof value === 'string')
    )
    .join('\n\n');

const buildReferencePlaceholder = ({ author, year }: CitationPair) =>
  `${author}. (${year}). [[Add full APA 7th edition source details for this cited work: title, journal or publisher, volume(issue), pages, DOI/URL where available. Verify before submission.]]`;

const mergeReferenceEntries = (content: string, projectData: any) => {
  const existingEntries = content ? parseResearchReferences(cleanExportText(content)).map(entry=>entry.text) : [];
  const autoEntries = extractCitationPairs(collectProjectCitationText(projectData))
    .filter((pair) => !hasReadableResearchReference(existingEntries.join('\n\n'),pair.author,pair.year))
    .map(buildReferencePlaceholder);

  if (existingEntries.length || autoEntries.length) return [...existingEntries, ...autoEntries];
  return ['[[List all cited sources in APA 7th edition format.]]'];
};

const referenceContentOrPlaceholder = (content: string, projectData: any) => {
  const entries = mergeReferenceEntries(content, projectData);
  const hasRealContent = Boolean(content || entries.some((entry) => !entry.includes('[[List all cited')));

  const references = manuscriptReferenceLinks(content);
  return entries.flatMap((entry) => references.some(reference => reference.text === entry)
    ? chapterManuscriptBlocks(`<p style="padding-left:36pt;text-indent:-36pt">${entry.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`, '', { references, bibliography: true })
    : [paragraph(entry, { italics: !hasRealContent || entry.includes('[[Add full APA'), hanging: true })]);
};

const conceptualFrameworkPlaceholder = (text: string) => {
  const plain = cleanExportText(text);
  if (!/conceptual framework|theoretical framework/i.test(plain)) return null;
  if (!/[|_]{2,}|-{6,}/.test(stripHtml(text))) return null;
  return 'Conceptual framework: [[Insert the approved conceptual framework figure here, showing independent variables, intervening variables, and the dependent variable. Explain the diagram in the paragraph below.]]';
};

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

const addRegisteredChapter4Assets = (children: Array<Paragraph | import('docx').Table>, projectData: any) => {
  const items = tableFigureItems(projectData).filter((item: any) => item.managedBy !== 'objective-findings-v1');
  if (!items.length) return;

  children.push(heading('Registered Tables, Figures and Pictures', HeadingLevel.HEADING_2));
  items.forEach((item: any) => {
    children.push(paragraph(`${item.number}: ${item.title}`, { bold: true, alignment: AlignmentType.CENTER }));
    if (Array.isArray(item.rows) && item.rows.length) {
      children.push(paragraph('Category    Frequency    Percentage', { bold: true }));
      item.rows.forEach((row: any) => {
        children.push(paragraph(`${row.label}    ${row.frequency}    ${row.percentage}%`));
      });
      children.push(paragraph(`Total    ${item.total ?? item.rows.reduce((sum: number, row: any) => sum + Number(row.frequency || 0), 0)}    100%`, { bold: true }));
    }
    if (item.chartType === 'bar' || item.chartType === 'pie') {
      children.push(paragraph(`[[Insert ${item.chartType === 'pie' ? 'pie chart' : 'bar graph'} based on the table above.]]`, { italics: true, alignment: AlignmentType.CENTER }));
    }
    if (item.imageName) {
      children.push(paragraph(`[[Insert uploaded image/result: ${item.imageName}]]`, { italics: true, alignment: AlignmentType.CENTER }));
    }
    children.push(paragraph(item.note || '[[Briefly interpret what this result shows.]]', { italics: !item.note }));
  });
};

const cleanTitle = (title?: string) => (title || 'RESEARCH TITLE').trim().toUpperCase();


const addSection = (children: Array<Paragraph | import('docx').Table>, projectData: any, title: string, path: string[], placeholderText: string, structuredSections: readonly string[] = []) => {
  children.push(heading(sectionBodyTitle(title, path[0], path[1]), HeadingLevel.HEADING_2));
  const cleaned = cleanManuscriptSection(getTemplateContent(projectData, path), title, path[0], path[1]);
  if (cleaned.problems.length) throw new Error(`${title}: ${cleaned.problems[0].message}`);
  const rawContent = cleaned.html;
  const references = manuscriptReferenceLinks(getNestedValue(projectData?.chapters, ['references', 'content']));
  if (references.length || structuredSections.includes(path.join('.')) || hasStructuredManuscriptContent(rawContent)) children.push(...chapterManuscriptBlocks(rawContent, placeholderText, { preserveTableHeaders: true, references }));
  else if (path[0] === 'chapter4' && path[1] === 'objectiveFindings' && projectData?.chapters?._objectiveFindings?.publication) children.push(...chapterManuscriptBlocks(rawContent, placeholderText));
  else children.push(...contentOrPlaceholder(rawContent, placeholderText));
};

export type ChapterExportScope = { chapterKey: 'chapter1' | 'chapter2' | 'chapter3'; sectionIds: string[] };

export const buildTemplateDocx = async (projectType: 'proposal' | 'report', projectData: any, scope?: ChapterExportScope, attachmentContext?:AppendixExportContext, options: { structuredSections?: readonly string[] } = {}) => {
  if (!scope) assertManuscriptExportable({ ...projectData, type: projectType });
  if (import.meta.env?.DEV && projectType === 'report' && !scope && projectData?.chapters?._objectiveFindings) {
    const { inspectFindingsPublication } = await import('@/lib/researchWorkspace/objectiveFindings');
    if ((await inspectFindingsPublication(projectData)).status !== 'current') throw new Error('Preview and confirm the current objective findings before exporting this report. The saved manuscript has not been changed.');
  }
  const structure = projectType === 'report' ? reportStructure : proposalStructure;
  if (scope) {
    const chapter = structure[scope.chapterKey];
    const selected = Object.entries(chapter?.sections || {}).filter(([id]) => scope.sectionIds.includes(id));
    if (!selected.length) throw new Error('Choose at least one valid chapter section to download.');
    const children: Array<Paragraph | import('docx').Table> = [heading(chapter.title)];
    for (const [id, section] of selected) {
      if (id === 'generalObjective' && !scope.sectionIds.includes('researchObjectives')) children.push(heading('1.3 Research Objectives', HeadingLevel.HEADING_2));
      addSection(children, projectData, section.title, [scope.chapterKey, id], section.description, options.structuredSections);
    }
    const references = getNestedValue(projectData?.chapters, ['references', 'content']);
    if (references || extractCitationPairs(collectProjectCitationText(projectData)).length) children.push(newPageHeading('REFERENCES'), ...referenceContentOrPlaceholder(references, projectData));
    return packResearchWord(new Document({
      styles: { default: { document: { run: { font: 'Times New Roman', size: 24 }, paragraph: { spacing: { line: 480, after: 0 } } } } },
      sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 }, pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL } } },
        footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], font: 'Times New Roman', size: 24 })] })] }) }, children }],
    }));
  }
  const appendixImages=await resolveAppendixImages(projectData?.chapters?._appendixAttachments,Object.keys(getAppendixSections(projectType)),attachmentContext);
  const student = projectData?.student || {};
  const title = cleanTitle(projectData?.title || student.researchTopic);
  const name = student.name || '[[Candidate name]]';
  // Preserve validated saved edits, but never import raw cover formatting or legacy pages.
  // Native vertical justification spreads the blocks without fixed blank lines.
  const coverBlocks = savedResearchTitlePageBlocks(projectType, getTemplateContent(projectData, ['preliminaryPages', 'titlePage']))
    ?? researchTitlePageBlocks(projectType, title, student);
  const cover = coverBlocks.map(block => new Paragraph({
    alignment: AlignmentType.CENTER,
    keepLines: true,
    spacing: { before: 0, after: 0, line: 480, lineRule: LineRuleType.AUTO },
    children: block.lines.flatMap((line, index) => [
      ...(index ? [new TextRun({ break: 1 })] : []),
      textRun(line, { bold: block.bold }),
    ]),
  }));
  const prelim: Array<Paragraph | TableOfContents> = [];
  for (const key of preliminaryKeys(projectType).filter(key => key !== 'titlePage')) {
    const section = structure.preliminaryPages.sections[key];
    prelim.push(heading(section.title.replace(/^[ivx]+\.\s*/i, '').toUpperCase(), HeadingLevel.HEADING_1, AlignmentType.CENTER, prelim.length > 0));
    const saved = getTemplateContent(projectData, ['preliminaryPages', key]);
    if (key === 'tableOfContents') prelim.push(new TableOfContents('', { headingStyleRange: '1-3' }));
    else if (key === 'listOfTables') {
      const hasCaptions = appendixImages.length > 0 || Object.entries(projectData?.chapters || {})
        .filter(([chapter]) => /^chapter[1-5]$/.test(chapter) || chapter === 'appendices')
        .some(([, content]) => Object.values(content || {}).some(value => typeof value === 'string'
          && /^(?:Table|Figure|Picture)\s+\d+(?:\.\d+)*\s*[:.]/im.test(stripHtml(value))));
      if (hasCaptions) prelim.push(new TableOfContents('', { stylesWithLevels: [new StyleLevel('ResearchCaption', 1)] }));
      else if (saved) prelim.push(...contentOrPlaceholder(saved, section.description));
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
    else if (key === 'approval') prelim.push(paragraph(`Approval page template for this research ${projectType}. Approval must be completed and authenticated by the authorised supervisor and principal; it has not been verified by this tool.`), paragraph('Supervisor name: __________________ Signature: __________________ Date: __________'), paragraph('Principal name: __________________ Signature: __________________ Date: __________'));
    else prelim.push(...contentOrPlaceholder('', section.description));
  }
  const main: Array<Paragraph | import('docx').Table> = [];
  for (const [key, chapter] of Object.entries(structure).filter(([key]) => /^chapter[1-5]$/.test(key))) {
    main.push(heading(chapter.title, HeadingLevel.HEADING_1, AlignmentType.CENTER, main.length > 0));
    for (const [field, section] of Object.entries(chapter.sections || {})) {
      if (field === 'researchObjectives') main.push(heading(section.title, HeadingLevel.HEADING_2));
      else addSection(main, projectData, section.title, [key, field], section.description, options.structuredSections);
    }
    if (key === 'chapter4') addRegisteredChapter4Assets(main, projectData);
  }
  const savedReferences = getNestedValue(projectData?.chapters, ['references', 'content']);
  main.push(newPageHeading('REFERENCES'), ...(options.structuredSections?.includes('references.content') || hasStructuredManuscriptContent(savedReferences) ? chapterManuscriptBlocks(savedReferences, 'Add references.', { preserveTableHeaders: true, references: manuscriptReferenceLinks(savedReferences), bibliography: true }) : referenceContentOrPlaceholder(savedReferences, projectData)), newPageHeading('APPENDICES'));
  for (const [key, section] of Object.entries(getAppendixSections(projectType))) {
    let saved = getTemplateContent(projectData, ['appendices', key]);
    if(key === 'tools' && !saved) saved = projectData?.chapters?._studyContext?._toolsAppendix || '';
    if (key === 'ethicalRequirements' && !saved) saved = ['consentForm', 'approvalLetters', 'introductionLetter', 'schoolApprovals'].map(field => getNestedValue(projectData?.chapters, ['appendices', field])).filter(Boolean).join('\n\n');
    const cleaned = cleanManuscriptSection(saved, section.title, 'appendices', key);
    if (cleaned.problems.length) throw new Error(`${section.title}: ${cleaned.problems[0].message}`);
    saved = cleaned.html;
    main.push(heading(section.title, HeadingLevel.HEADING_2), ...(options.structuredSections?.includes(`appendices.${key}`) || hasStructuredManuscriptContent(saved) ? chapterManuscriptBlocks(saved, section.description, { preserveTableHeaders: true }) : contentOrPlaceholder(saved, section.description)));
    for(const [index,image] of appendixImages.filter(image=>image.reference.appendixKey===key).entries()){
      const ref=image.reference,scale=Math.min(1,600/ref.width,650/ref.height),caption=ref.caption||`Image ${index+1}`;
      main.push(new Paragraph({alignment:AlignmentType.CENTER,keepNext:true,spacing:{line:240,before:160,after:120},children:[new ImageRun({type:ref.mimeType==='image/png'?'png':'jpg',data:image.bytes,transformation:{width:ref.width*scale,height:ref.height*scale},altText:{name:ref.id,title:caption,description:caption}})]}),new Paragraph({style:'ResearchCaption',alignment:AlignmentType.CENTER,keepLines:true,spacing:{line:480,after:160},children:[textRun(caption)]}));
    }
  }
  const footer = () => new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], font: 'Times New Roman', size: 24 })] })] });
  const page = { size: { width: 11906, height: 16838 }, margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } };
  const doc = new Document({
    compatibility: { doNotExpandShiftReturn: true },
    features: { updateFields: true },
    styles: {
      default: { document: { run: { font: 'Times New Roman', size: 24 }, paragraph: { spacing: { line: 480, after: 0 } } } },
      paragraphStyles: ['ResearchCaption', 'TOC1', 'TOC2', 'TOC3'].map(id => ({ id, name: id, basedOn: 'Normal', run: { font: 'Times New Roman', size: 24, color: '000000' }, paragraph: { spacing: { line: id.startsWith('TOC') ? 240 : 480, after: 0 } } })),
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
  onProgress?: (message: string) => void
): Promise<{ url: string; format: string }> {
  if (format !== 'docx' && format !== 'pdf') throw new Error('Choose PDF or editable DOCX.');
  const blob = await buildTemplateDocx(projectType, projectData, undefined, {ownerId:userId,projectId});
  if (format === 'pdf') {
    const { createManuscriptPdf } = await import('./manuscriptPdf');
    const pdf = await createManuscriptPdf(blob, projectData?.title || 'Research manuscript', onProgress);
    return { url: URL.createObjectURL(pdf), format: 'pdf' };
  }
  return { url: URL.createObjectURL(blob), format: 'docx' };
}
