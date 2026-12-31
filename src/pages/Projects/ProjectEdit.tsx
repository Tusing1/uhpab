import {StudyFinder} from '@/components/research/StudyFinder';
import {addStudies,apaByline,checkedAttribution,evidencePrompt,prepareStudies,reviewMessage} from '@/lib/apaEvidence';
import type {ChapterSource as CitedPaper} from '@/lib/chapterWorkspace';
import {sectionCitationPolicy as citationRule} from '@/lib/uhpabWritingEngine';
import {requireOpeningFit,checkManually} from '@/lib/openingLength';
import { useSectionRecovery } from '@/hooks/useSectionRecovery';
import { recoveryKey, getCopy } from '@/lib/sectionRecovery';
import { linkedProposal } from '@/lib/submissionReview';
import StudyData from '@/components/research/StudyData';
import FullReport from '@/components/research/FullReport';
import RespondentProfile from '@/components/research/RespondentProfile';
import { ResultsJourney } from '@/components/research/ResponseWorkflow';
import { ResultChanges } from '@/components/research/ResultChanges';
import ResearchSynthesis from '@/components/research/ResearchSynthesis';
import { retainSimulation, managed, publishAnalysis } from '@/lib/responseAnalysis';
import { interpretation as describeResponses } from '@/lib/studyData';
import WritingCoach from '@/components/projects/WritingCoach';
import { parseResearchReferences } from '@/lib/researchCitations';
import { ResearchCompanion } from '@/components/projects/ResearchCompanion';
import { ResearchReview } from '@/components/projects/ResearchReview';
import { CheckSavedDoi, SourceLookup } from '@/components/projects/SourceLookup';
import { bibliographyRows, checkDraftSources, citationByline, doiIn, referenceMap } from '@/lib/sourceReview';
import { legacySectionAliases } from '@/data/researchGuidelineRules';
import { replaceReferenceEntry, referenceParagraph } from '@/lib/projectReferences';
import { studentPlan, type PlanStep } from '@/lib/studentPlan';
import { NextTask } from '@/components/projects/StudentChecks';
import { revisionKey } from '@/lib/submissionWorkspace';
import ReportTrace from '@/components/research/ReportTrace';
import { appendManualCitation, validCitationYear } from '@/lib/manualCitation';
import React, { useState, useEffect } from 'react';
import { extractResearchCitations, hasReadableResearchReference } from '@/lib/researchCitations';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { observeCssHeight } from '@/lib/measuredCssHeight';
import { WorkspacePage } from '@/components/workspace/WorkspacePage';
import { WorkspaceActionDock, WorkspaceEmptyState, WorkspaceInputField, WorkspaceTextField } from '@/components/workspace/WorkspaceWorkflow';
import { ProjectWorkspaceNav } from '@/components/projects/ProjectWorkspaceNav';
import '@/components/projects/project-writing.css';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useProjects } from '@/contexts/ProjectContext';
import { toast } from "sonner";
import { 
  AlertCircle, 
  ArrowLeft, 
  ArrowRight,
  Presentation,
  Save, 
  Download, 
  Sparkles, 
  FileText, 
  BookText, 
  Copy, 
  Download as DownloadIcon, 
  Wand,
  Bold,
  Italic,
  Underline,
  Pilcrow,
  PilcrowLeft,
  PilcrowRight,
  IndentDecrease,
  IndentIncrease,
  ChevronRight,
  ChevronDown,
  ListChecks,
  CheckCircle2,
  Loader2,
  Plus,
  Quote,
  Search,
  TableProperties,
  Trash2,
  Pencil,
  BarChart3,
  PieChart as PieChartIcon,
  ClipboardCheck,
  Library,
  Link as LinkIcon
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis
} from 'recharts';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import { OperationProgress } from '@/components/ui/operation-progress';
import { useAuth } from '@/contexts/AuthContext';
import { generateReport } from '@/lib/api';
import { ManuscriptDownload, focusManuscriptDownloads } from '@/components/projects/ManuscriptDownload';
import {AnnualSeries} from '@/components/projects/AnnualSeries';
import {SectionCorrection} from '@/components/projects/SectionCorrection';
import {SupervisorCorrection} from '@/components/projects/SupervisorCorrection';
import {ProposalNotes} from '@/components/projects/ProposalNotes';
import {ManuscriptPages} from '@/components/projects/ManuscriptPages';
import {instrumentCountPreview} from '@/lib/manuscriptReadiness';
import { ManuscriptCorrectionDialog } from '@/components/projects/ManuscriptCorrectionDialog';
import { researchTitlePageHtml } from '@/lib/researchTitlePage';
import { sanitizeFileName, triggerBrowserDownload } from '@/lib/download';
import { AIContentGenerator } from '@/components/projects/AIContentGenerator';
import ChapterStudyDetails from '@/components/research/ChapterStudyDetails';
import ChapterSupportingMaterial from '@/components/research/ChapterSupportingMaterial';
import { assistedChapterDraft } from '@/lib/assistedChapterDraft';
const ResearchProjectTools = React.lazy(()=>import('@/components/research/ResearchProjectTools'));
import { sectionGuidance } from '@/lib/sectionGuidance';
import LiteratureNotes from '@/components/research/LiteratureNotes';
import FrameworkEditor from '@/components/research/FrameworkEditor';
import { resultData, parseCounts, plannedPhrases } from '@/lib/resultPresentation';
import { reviewObjectives, type ReviewGroup } from '@/lib/literatureNotes';
import SectionExplanation from '@/components/research/SectionExplanation';
import DraftComparison from '@/components/research/DraftComparison';
import { academicProfile } from '@/lib/academicProfile';
import AcademicProfile from '@/components/research/AcademicProfile';
import type { ChapterWorkspace } from '@/lib/chapterWorkspace';
import { generationNeeds, workspaceWritingContext, reviewWorkspaceSection, sanitizeChapterHtml } from '@/lib/chapterWorkspace';
import { mergeActiveWriting, projectChapterWorkspace, sectionReviewed, writingSections, updateProjectStudyWorkspace } from '@/lib/projectWritingFlow';
import { projectWritingTarget, projectWritingSearch } from '@/lib/projectSectionNavigation';
import { exportFailure, isWritingPageUpdateError, writingFailure } from '@/lib/writingFailure';
import { useWritingNavigationGuard } from '@/hooks/useWritingNavigationGuard';
import { Label } from '@/components/ui/label';
import { proposalStructure, reportStructure } from '@/data/uhpabGuidelines';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuLabel, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { SectionNavigation } from "./SectionNavigation";
import { ProjectEditorContent } from "./ProjectEditorContent";
import {AppendixAttachments} from '@/components/projects/AppendixAttachments';
import {runtimeConfig, isSupabaseConfigured} from '@/lib/runtimeConfig';
import { projectSaveLabel } from '@/lib/projectSave';
import { hasProjectReference } from '@/lib/projectReferences';
import { cn } from '@/lib/utils';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { generateWriting } from '@/lib/personalWritingProvider';
import { supabase } from '@/integrations/supabase/client';
import { getComponentContent } from '@/lib/studentContent';
import {
  buildUhpabGenerationPrompt,
  getUhpabSectionContract,
  hasUsableGeneratedContent,
  normalizeUhpabGeneratedDraft,
  type UhpabWritingAction,
  type UhpabWritingContext
} from '@/lib/uhpabWritingEngine';

const projectDownloadSteps = [
  'Collect sections',
  'Apply UHPAB format',
  'Build DOCX',
  'Start download',
];

const buildDefaultChapters = (projectType: 'proposal' | 'report') => {
  const structure = projectType === 'report' ? reportStructure : proposalStructure;
  return Object.fromEntries(Object.entries(structure).map(([key, section]) => [
    key, section.sections ? Object.fromEntries(Object.keys(section.sections).map(field => [field, ''])) : { content: '' },
  ]));
};

const buildDefaultProgress = (projectType: 'proposal' | 'report') => ({
  preliminaryPages: 0,
  chapter1: 0,
  chapter2: 0,
  chapter3: 0,
  ...(projectType === 'report' ? { chapter4: 0, chapter5: 0 } : {}),
  references: 0,
  appendices: 0
});

const autoFilledComponentIds = new Set([
  'titlePage',
  'declaration',
  'approval',
  'approvalSheet',
  'iDeclaration',
  'iiApproval',
  'viTableOfContents',
  'tableOfContents',
  'viiListOfTablesPicturesAndFigures',
  'listOfTables',
  'listOfFigures'
]);

const deferredFinalPageIds = new Set([
  'tableOfContents',
  'viTableOfContents',
  'acronyms',
  'viiiAbbreviationsAcronyms',
  'listOfAcronyms',
  'definitions',
  'ixOperationalDefinitions',
  'operationalDefinitions',
  'viiListOfTablesPicturesAndFigures',
  'listOfTables',
  'listOfFigures',
  'xAbstract',
  'abstract'
]);

const isAutoFilledComponent = (section: string, component: string) =>
  section === 'preliminaryPages' && autoFilledComponentIds.has(component);

const getWorkflowOrder = (projectType: 'proposal' | 'report') => [
  'preliminaryPages',
  'chapter1',
  'chapter2',
  'chapter3',
  ...(projectType === 'report' ? ['chapter4', 'chapter5'] : []),
  'references',
  'appendices'
];

const getAutoFilledPreview = (component: string, projectTitle: string, user: any, projectType?: 'proposal' | 'report') => {
  const title = projectTitle || user?.researchTopic || '[[Research title]]';
  const name = user?.name || '[[Candidate name]]';
  const documentLabel = projectType === 'report' ? 'research report' : 'research proposal';

  if (['titlePage'].includes(component)) {
    return researchTitlePageHtml(projectType === 'report' ? 'report' : 'proposal', title, user);
  }

  if (['declaration', 'iDeclaration'].includes(component)) {
    return `<p>I, ${name}, declare that this ${documentLabel} titled "${title}" is my original work.</p><p>Signature: __________________ Date: __________________</p>`;
  }

  if (['approval', 'approvalSheet', 'iiApproval'].includes(component)) {
    const school=user?.schoolName?.trim();
    const lines=['Supervisor','Principal'].map(role=>'<p><strong>'+role+'</strong></p><p>Name: ______________________________________________</p><p>Signature: _______________________ &nbsp; Date: ______________</p>').join('');
    return (school?'<p><strong>'+escapeHtml(school)+'</strong></p>':'')+'<p>For completion by the authorised supervisor and principal after review.</p>'+lines;
  }

  if (['tableOfContents', 'viTableOfContents'].includes(component)) {
    return '<p>[[The DOCX template includes all required headings. Update page numbers after writing the document.]]</p>';
  }

  if (['viiListOfTablesPicturesAndFigures', 'listOfTables', 'listOfFigures'].includes(component)) {
    return '<p>[[List tables, pictures, and figures with page numbers after completing data presentation.]]</p>';
  }

  return '<p>[[This page is supplied as a structured placeholder in the DOCX template. Edit only if your school requires extra wording.]]</p>';
};

const toRoman = (value: number) => {
  const numerals: Array<[number, string]> = [
    [10, 'x'],
    [9, 'ix'],
    [5, 'v'],
    [4, 'iv'],
    [1, 'i']
  ];
  let remaining = value;
  let output = '';
  for (const [number, numeral] of numerals) {
    while (remaining >= number) {
      output += numeral;
      remaining -= number;
    }
  }
  return output;
};

const estimateWords = (html = '') =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&amp;|&lt;|&gt;/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

const stripHtml = (html = '') =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&amp;|&lt;|&gt;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const stripHtmlWithBreaks = (html = '') =>
  html
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<\/li>/gi, '\n')
    .replace(/<\/(h[1-6]|p|div|tr)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/td>\s*<td[^>]*>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\r/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const escapeHtml = (value = '') =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const hasDocumentArtifacts = (content = '') => {
  // Long answer lines in questionnaires are not Markdown emphasis.
  const text = stripHtmlWithBreaks(content).replace(/_{4,}/g, '');
  if (!text) return false;

  if (/(^|\s)#{1,6}\s+/m.test(text)) return true;
  if (/\*\*[^*]+\*\*|__[^_]+__|`[^`]+`/.test(text)) return true;
  if (/\[oaicite:\d+\]|\bturn\d+search\d+\b|contentReference|attributableIndex/i.test(text)) return true;

  return text.split(/\n+/).some((line) => {
    const cleanLine = line.trim();
    if (!cleanLine) return false;
    const pipeCount = (cleanLine.match(/\|/g) || []).length;
    if (pipeCount >= 2) return true;
    if (/^[|=\-. ]{8,}$/.test(cleanLine)) return true;
    return false;
  });
};

const cleanSavedResearchContent = (content = '') => {
  if (!content || typeof content !== 'string') return content;
  if (!hasDocumentArtifacts(content)) return content;

  const originalText = stripHtmlWithBreaks(content);
  const markdownCleaned = originalText
    .replace(/^\s*#{1,6}\s*/gm, '')
    .replace(/\s+#{1,6}\s+/g, '\n')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[oaicite:\d+\]|\bturn\d+search\d+\b|contentReference|attributableIndex/gi, '')
    .replace(/\s+\[/g, ' [')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (
    /conceptual framework|theoretical framework|study variables/i.test(markdownCleaned) &&
    /[|_]{2,}|-{6,}|={6,}/.test(originalText)
  ) {
    return [
      '<p>Conceptual framework: [[Insert the approved conceptual framework figure here, showing independent variables, intervening variables, and the dependent variable.]]</p>',
      '<p>Explain the relationship between these variables in one clear paragraph after adding the figure.</p>',
    ].join('');
  }

  const cleanedLines = markdownCleaned
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => {
      if (!line) return false;
      const pipeCount = (line.match(/\|/g) || []).length;
      if (pipeCount >= 2) return false;
      if (/^[|_\-=.\s]+$/.test(line)) return false;
      if (/^(?:[-_=]{5,}|\|{2,})$/.test(line)) return false;
      return true;
    });

  return cleanedLines.length
    ? cleanedLines.map((line) => `<p>${escapeHtml(line)}</p>`).join('')
    : '';
};

const extractCitationKeys = (text = '') => {
  const clean = stripHtml(text);
  const keys = new Set<string>();
  const parenthetical = /\(([A-Z][A-Za-z'’-]+)(?:\s+et\s+al\.)?(?:\s*&\s*[A-Z][A-Za-z'’-]+)?(?:,\s*\d{4}[a-z]?)+[^)]*\)/g;
  const narrative = /\b([A-Z][A-Za-z'’-]+)(?:\s+et\s+al\.)?\s+\((\d{4}[a-z]?)\)/g;

  let match: RegExpExecArray | null;
  while ((match = parenthetical.exec(clean))) {
    const year = match[0].match(/\d{4}[a-z]?/)?.[0];
    if (year) keys.add(`${match[1]} ${year}`);
  }
  while ((match = narrative.exec(clean))) {
    keys.add(`${match[1]} ${match[2]}`);
  }

  return Array.from(keys).sort();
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
  return aliases[cleaned.toLowerCase()] || cleaned.replace(/\bet\s+al\.$/i, '').trim();
};

const extractCitationKeysWide = (text = '') => {
  const clean = stripHtml(text);
  const keys = new Set<string>();

  const addKey = (author: string, year: string) => {
    const normalizedAuthor = normalizeCitationAuthor(author);
    if (!normalizedAuthor || !/^(?:19|20)\d{2}[a-z]?$/.test(year)) return;
    keys.add(`${normalizedAuthor} ${year}`);
  };

  const parenthetical = /\(([^()]*?(?:19|20)\d{2}[a-z]?[^()]*)\)/g;
  const narrative = /\b([A-Z][A-Za-z'’/-]+(?:\s+(?:et\s+al\.?|and|&|of|the|for|on|[A-Z][A-Za-z'’/-]+)){0,8})\s+\(((?:19|20)\d{2}[a-z]?)\)/g;

  let match: RegExpExecArray | null;
  while ((match = parenthetical.exec(clean))) {
    match[1].split(';').forEach((segment) => {
      const year = segment.match(/\b(?:19|20)\d{2}[a-z]?\b/)?.[0];
      if (!year) return;
      const author = segment
        .slice(0, segment.indexOf(year))
        .replace(/,\s*$/g, '')
        .trim();
      addKey(author, year);
    });
  }
  while ((match = narrative.exec(clean))) {
    addKey(match[1], match[2]);
  }

  return Array.from(keys).sort();
};

const buildReferencePlaceholderFromKey = (key: string) => {
  const match = key.match(/^(.*)\s+((?:19|20)\d{2}[a-z]?|n\.d\.)$/i);
  const author = match?.[1]?.trim() || key;
  const year = match?.[2]?.trim() || 'n.d.';
  return `${author}. (${year}). [[Add full APA 7th edition source details: title, journal or publisher, volume(issue), pages, DOI/URL where available. Verify before submission.]]`;
};

const splitCitationKey = (key: string) => {
  const match = key.match(/^(.*)\s+((?:19|20)\d{2}[a-z]?|n\.d\.)$/i);
  return {
    author: match?.[1]?.trim() || key,
    year: match?.[2]?.trim() || '',
  };
};

const getReferenceYear = (entry: string) => entry.match(/\((\d{4}[a-z]?)\)|\b(19|20)\d{2}\b/)?.[1]?.replace(/[a-z]$/, '') || entry.match(/\b(19|20)\d{2}\b/)?.[0] || '';

const makeReferenceParagraph = referenceParagraph;

const buildReferenceItem = (reference: string, sourceType: string, acceptedOld = false) => ({
  id: crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
  reference,
  sourceType,
  acceptedOld,
  year: getReferenceYear(reference),
  createdAt: new Date().toISOString()
});

const chapter4ObjectiveOptions = [
  { value: 'demographics', label: 'Demographics / characteristics' },
  { value: 'objective1', label: 'Objective 1 findings' },
  { value: 'objective2', label: 'Objective 2 findings' },
  { value: 'objective3', label: 'Objective 3 findings' },
  { value: 'other', label: 'Other Chapter 4 result' }
];

const buildAssetCaptionHtml = (item: any) => [
  `<p style="text-align:center; margin:12px 0 4px;"><strong>${item.number}: ${item.title}</strong></p>`,
  item.imageName ? `<p style="text-align:center; font-style:italic;">[[Insert uploaded image/result: ${item.imageName}]]</p>` : '',
  item.note ? `<p>${item.note}</p>` : '<p>[[Briefly interpret what this result shows.]]</p>'
].filter(Boolean).join('');

const buildTablesFiguresListHtml = (items: any[] = []) => {
  if (!items.length) {
    return '<p>[[List tables, pictures, and figures with page numbers after completing data presentation.]]</p>';
  }

  return items
    .map((item) => `<p>${item.number}: ${item.title} .......... [[page]]</p>`)
    .join('');
};

const chartColors = ['#2563eb', '#16a34a', '#f59e0b', '#dc2626', '#7c3aed', '#0891b2'];



const getResultInterpretation = (rows: Array<{ label: string; frequency: number; percentage: number }>, title: string) => {
  const total = rows.reduce((sum, row) => sum + row.frequency, 0);
  if (!total) return 'No responses recorded. Percentages cannot be interpreted.';
  const highest = [...rows].sort((a, b) => b.frequency - a.frequency)[0];
  const leaders = rows.filter(row => row.frequency === highest.frequency);
  const count = `${highest.frequency} of ${total} (${highest.percentage}%)`;
  if (leaders.length > 1) return `For ${title}, ${leaders.map(row => '"' + row.label + '"').join(', ')} tied for the highest count, each with ${count}.`;
  return `For ${title}, "${highest.label}" had the highest count: ${count}.`;
};

const buildResultTableHtml = (item: any) => {
  const rows = item.rows || [];
  const total = rows.reduce((sum: number, row: any) => sum + Number(row.frequency || 0), 0);
  return [
    `<p style="text-align:center; margin:12px 0 4px;"><strong>${item.number}: ${item.title}</strong></p>`,
    '<table style="width:100%; border-collapse:collapse; margin:12px 0;">',
    '<tr><th style="border:1px solid #94a3b8; padding:6px;">Category</th><th style="border:1px solid #94a3b8; padding:6px;">Frequency</th><th style="border:1px solid #94a3b8; padding:6px;">Percentage</th></tr>',
    ...rows.map((row: any) => `<tr><td style="border:1px solid #94a3b8; padding:6px;">${row.label}</td><td style="border:1px solid #94a3b8; padding:6px; text-align:center;">${row.frequency}</td><td style="border:1px solid #94a3b8; padding:6px; text-align:center;">${row.percentage}%</td></tr>`),
    `<tr><td style="border:1px solid #94a3b8; padding:6px;"><strong>Total</strong></td><td style="border:1px solid #94a3b8; padding:6px; text-align:center;"><strong>${total}</strong></td><td style="border:1px solid #94a3b8; padding:6px; text-align:center;"><strong>${total > 0 ? '100%' : '0%'}</strong></td></tr>`,
    '</table>',
    `<p>${item.note || getResultInterpretation(rows, item.title)}</p>`
  ].join('');
};

const shouldCreateChartFigure = (chartType: string) => chartType === 'bar' || chartType === 'pie' || chartType === 'table-bar' || chartType === 'table-pie';

const sourceUseOptions = [
  { value: 'background', label: 'Chapter 1 background' },
  { value: 'statementOfProblem', label: 'Chapter 1 problem statement' },
  { value: 'literatureIntroduction', label: 'Literature introduction (2.0)' },
  { value: 'objective1', label: 'Literature objective 1' },
  { value: 'objective2', label: 'Literature objective 2' },
  { value: 'objective3', label: 'Literature objective 3' },
  { value: 'methodology', label: 'Methodology' },
  { value: 'discussion', label: 'Discussion' },
  { value: 'other', label: 'Other' }
];

const sourceTypeOptions = ['article', 'website', 'guideline', 'report', 'pdf', 'other'];

const makeCitationText = (source: any) => {
  const author = source.authors || source.organization || 'Source';
  const firstAuthor = apaByline(source.apaReference||'') || String(author).split(/,|&| and /)[0].trim();
  return `(${firstAuthor}, ${source.year || 'n.d.'})`;
};

const buildApaFromSource = (source: any) => {
  if (source.apaReference?.trim()) return source.apaReference.trim();
  const author = source.authors || source.organization || '[[Author or organization]]';
  const year = source.year || 'n.d.';
  const title = source.title || '[[Title]]';
  const locator = source.doi ? ` https://doi.org/${source.doi.replace(/^https?:\/\/doi\.org\//i, '')}` : source.url ? ` ${source.url}` : '';
  return `${author}. (${year}). ${title}.${locator}`.replace(/\s+/g, ' ').trim();
};

const buildSourceItem = (draft: any) => {
  const apaReference = buildApaFromSource(draft);
  return {
    id: crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    title: draft.title.trim() || 'Untitled source',
    authors: draft.authors.trim(),
    year: draft.year.trim() || 'n.d.',
    sourceType: draft.sourceType,
    doi: draft.doi.trim(),
    url: draft.url.trim(),
    apaReference,
    citationText: makeCitationText({ ...draft, apaReference }),
    notes: draft.notes.trim(),
    intendedUse: draft.intendedUse,
    acceptedOld: false,
    createdAt: new Date().toISOString()
  };
};

const generateEvidenceSearchStrings = (title: string, sectionLabel: string) => {
  const core = title
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 3)
    .slice(0, 8);
  const base = core.length ? core.join(' AND ') : 'research topic';
  const sectionHint = sectionLabel.toLowerCase().includes('literature') ? 'literature review' : sectionLabel;
  return [
    base,
    `${base} AND Uganda`,
    `${base} AND Africa`,
    `${base} AND "${sectionHint}"`,
    `${base} AND (knowledge OR attitude OR practice OR factors) AND Uganda`
  ];
};

const ProjectEdit = () => {
  
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const reviewParams = new URLSearchParams(location.search);
  const [correctionOpen, setCorrectionOpen] = useState(() => new URLSearchParams(location.search).get('review') === 'manuscript');
  const [error, setError] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [reviewCopy,setReviewCopy] = useState(true);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [downloadStatus, setDownloadStatus] = useState('');
  const [activeTab, setActiveTab] = useState('editor');
  const [selectedSection, setSelectedSection] = useState('preliminaryPages');
  const [selectedComponent, setSelectedComponent] = useState('titlePage');
  const [downloadFormat, setDownloadFormat] = useState<'pdf' | 'docx' | 'doc'>('docx');
  const [lastDownload, setLastDownload] = useState<{ url: string; fileName: string; warnings?:string[] } | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [temporaryContent, setTemporaryContent] = useState('');
  const [citationDraft, setCitationDraft] = useState({ author: '', year: '' });
  const [referenceSearch,setReferenceSearch]=useState('');
  const [referenceFilter,setReferenceFilter]=useState('all');
  useEffect(()=>setReferenceSearch(''),[projectId]);
  const [manualReference, setManualReference] = useState('');
  const [editingReferenceId, setEditingReferenceId] = useState<string | null>(null);
  const [editingReferenceText, setEditingReferenceText] = useState('');
  const titleTools = React.useRef<HTMLDetailsElement>(null);
  const focusTitleAfterClose = React.useRef(false);
  const focusFilesAfterClose = React.useRef(false);
  const focusTitle = () => {
    if (!titleTools.current) return;
    titleTools.current.open = true;
    const field = titleTools.current.querySelector<HTMLTextAreaElement>('#editor-project-title');
    field?.focus({preventScroll:true});
    field?.scrollIntoView({block:'center'});
  };
  const [assetDraft, setAssetDraft] = useState({ type: 'Table', title: '', objectiveKey: 'demographics', note: '', imageName: '' });
  const [resultDraft, setResultDraft] = useState({
    title: '',
    objectiveKey: 'demographics',
    chartType: 'table-bar',
    rows: [
      { label: 'Yes', frequency: '' },
      { label: 'No', frequency: '' }
    ]
  });
  const [resultPaste, setResultPaste] = useState('');
  const [noteEdit,setNoteEdit]=useState<{project:string; id:string; original:string; text:string}|null>(null);
  const [sourceDraft, setSourceDraft] = useState({
    title: '',
    authors: '',
    year: '',
    sourceType: 'article',
    doi: '',
    url: '',
    apaReference: '',
    notes: '',
    intendedUse: 'background'
  });
  const editorPanelRef = React.useRef<HTMLDivElement>(null);
  const writingShellRef = React.useRef<HTMLDivElement>(null);
  const sectionBarRef = React.useRef<HTMLDivElement>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [supportPanelOpen, setSupportPanelOpen] = useState(false);
  const [sourcesView, setSourcesView] = useState(false);
  const [openEvidenceSections, setOpenEvidenceSections] = useState<string[]>([]);
  const [generationError, setGenerationError] = useState<ReturnType<typeof writingFailure> & { action: string } | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [roadmapOpen, setRoadmapOpen] = useState(true);
  const [roadmapVisible, setRoadmapVisible] = useState(false);
  const [sectionSearch,setSectionSearch] = useState('');
  const roadmapTriggerRef = React.useRef<HTMLButtonElement>(null);
  const roadmapSelectionPending = React.useRef(false);
  const [preparationExpanded, setPreparationExpanded] = useState(false);
  const [readingSupport, setReadingSupport] = useState(false);
  const [draftNotices, setDraftNotices] = useState<string[]>([]);
  const [toolsBusy, setToolsBusy] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [toolsLoaded, setToolsLoaded] = useState(false);
  const [pendingDraft, setPendingDraft] = useState<{project:string;section:string;component:string;current:string;proposed:string;workspace?:ChapterWorkspace;cited?:CitedPaper[];notices:string[];fingerprint:string} | null>(null);
  const [showPreparationErrors, setShowPreparationErrors] = useState(false);
  const [roadmapSection, setRoadmapSection] = useState('preliminaryPages');
  const loadedProject = React.useRef('');
  const loadedProjectRevision = React.useRef('');
  const saveLock = React.useRef(false);
  const generationRequest = React.useRef(0);
  const savedSnapshot = React.useRef('');
  
  const { projects, getProject, readSavedProject, updateProject, isLoading, loadError, reloadProjects } = useProjects();
  const { user } = useAuth();
  const privateDraftFlow = false;
  const [privateDraftConsent, setPrivateDraftConsent] = useState(false);
  const privateDraftClient = React.useRef<ReturnType<typeof import('@/lib/proposalDraftClient').createProposalDraftClient> | null>(null);
  useEffect(() => { privateDraftClient.current = null; setPrivateDraftConsent(false); }, [user?.id, projectId]);
  const exportRequest = React.useRef(0);
  const downloadLock = React.useRef(false);
  useEffect(() => {
    const requests = exportRequest;
    downloadLock.current = false;
    setIsDownloading(false);
    setLastDownload(null);
    return () => { requests.current++; };
  }, [user?.id, projectId]);
  useEffect(() => () => { if (lastDownload) URL.revokeObjectURL(lastDownload.url); }, [lastDownload]);
  const [appendixBusy,setAppendixBusy]=useState(false);
  const [projectData, setProjectData] = useState<any>(null);
  useEffect(() => {
    if (sectionBarRef.current && writingShellRef.current) return observeCssHeight(sectionBarRef.current, writingShellRef.current, '--project-section-bar-height');
  }, [projectData?.id, sourcesView, isLoading]);
  const [formData, setFormData] = useState<any>({
    title: '',
    chapters: buildDefaultChapters('proposal'),
    progress: buildDefaultProgress('proposal')
  });
  const study = React.useMemo(() => academicProfile(formData, projectData?.type || 'proposal', selectedSection, selectedComponent), [formData, projectData?.type, selectedSection, selectedComponent]);
  const plan = React.useMemo(() => studentPlan(formData, projectData?.type || 'proposal'), [formData, projectData?.type]);
  const draftKey=projectData?.id===projectId && user?.id && projectData?.userId===user.id
    ? recoveryKey(user.id,projectId!,selectedSection,selectedComponent):'';
  const revision=String(projectData?.updatedAt||'');
  const recovery=useSectionRecovery(draftKey,revision,getComponentContent(formData.chapters,selectedSection,selectedComponent)||'',isEditing,temporaryContent);
  const titleRequested = new URLSearchParams(location.search).has('focusTitle');
  useEffect(() => {
    if (!projectData?.id || !titleRequested) return;
    const frame=requestAnimationFrame(focusTitle);
    return () => cancelAnimationFrame(frame);
  }, [projectData?.id, titleRequested]);
  const formSnapshot = React.useMemo(()=>JSON.stringify(formData),[formData]);
  const pendingChanges = isEditing || Boolean(savedSnapshot.current && formSnapshot !== savedSnapshot.current) || reviewed !== sectionReviewed(formData, selectedSection, selectedComponent);
  const chapterWords = React.useMemo(()=>new Map(plan.steps.map(step=>[
    step.section+'.'+step.component, estimateWords(getComponentContent(formData.chapters,step.section,step.component))
  ])),[plan,formData.chapters]);
  const savedCitations = React.useMemo(()=>plan.steps.filter(step=>step.section!=='references')
    .map(step=>({section:step.section,component:step.component,citations:extractResearchCitations(step.text)})),[plan]);
  const editingCitationText = React.useDeferredValue(isEditing && (sourcesView || selectedSection==='chapter5') ? temporaryContent : null);
  const citationKeys = React.useMemo(()=>[...new Set(savedCitations.flatMap(step=>{
    const citations=editingCitationText!==null && step.section===selectedSection && step.component===selectedComponent
      ? extractResearchCitations(stripHtmlWithBreaks(editingCitationText)) : step.citations;
    return citations.map(c=>normalizeCitationAuthor(c.author)+' '+c.year.replace(/\s+/g,''));
  }))].sort(),[savedCitations,editingCitationText,selectedSection,selectedComponent]);
  const missingReferenceKeys = React.useMemo(()=>{
    const bibliography=stripHtmlWithBreaks(formData.chapters?.references?.content || '');
    return citationKeys.filter(key=>{
      const {author,year}=splitCitationKey(key);
      return !hasReadableResearchReference(bibliography,author,year);
    });
  },[citationKeys,formData.chapters?.references?.content]);
  const referenceEntries = React.useMemo(()=>bibliographyRows(formData.chapters?.references?.content || '',
    Array.isArray(formData.chapters?.references?.items) ? formData.chapters.references.items : []),[formData.chapters?.references]);
  const mappedReferences = React.useMemo(()=>sourcesView || selectedSection==='references' || selectedSection==='chapter5'
    ? referenceMap(referenceEntries,plan.steps) : [],[sourcesView,selectedSection,referenceEntries,plan]);
  const hasUnaddedSource = ['title','authors','year','doi','url','apaReference','notes'].some(key => sourceDraft[key as keyof typeof sourceDraft].trim());
  const originalReference = Array.isArray(formData.chapters.references?.items)
    ? formData.chapters.references.items.find((item: { id?: string; reference?: string } | null) => item?.id === editingReferenceId)?.reference : undefined;
  const hasUnaddedReference = Boolean(manualReference.trim() || (editingReferenceId && editingReferenceText !== originalReference));
  const pendingEvidence = hasUnaddedSource || hasUnaddedReference;
  const latestWritingForm = React.useRef(formData); latestWritingForm.current = formData;
  const leavingWithCopy = React.useRef(false);
  const unsavedNote=!!noteEdit && noteEdit.project===projectId && noteEdit.text!==noteEdit.original;
  useWritingNavigationGuard(pendingChanges || pendingEvidence || unsavedNote || isGenerating || toolsBusy || appendixBusy || !!pendingDraft, leavingWithCopy);

  // Track recently edited sections
  const [recentSections, setRecentSections] = useState<Array<{
    section: string;
    component: string;
    label: string;
    timestamp: Date;
  }>>([]);

  useEffect(() => {
    if (projectId) {
      const project = projects.find(p => p.id === projectId) || getProject(projectId);
      
      if (project) {
        const revision = `${project.id}:${project.updatedAt}`;
        // Unrelated context refreshes must not replace unsaved profile/tool edits.
        if (loadedProjectRevision.current === revision) return;
        if (loadedProject.current === project.id && !saveLock.current && (isEditing || pendingEvidence || JSON.stringify(latestWritingForm.current) !== savedSnapshot.current)) {
          setError('A newer project version is available. Your unsaved writing and source details have been kept. Download your draft before reloading; a stale save will not replace the newer version.');
          return;
        }
        loadedProjectRevision.current = revision;
        setProjectData(project);

        const fullStructure = buildDefaultChapters(project.type);
        const progressStructure = buildDefaultProgress(project.type);
        
        const loadedForm = {
          title: project.title,
          chapters: {
            ...fullStructure,
            ...retainSimulation(project.chapters,project.title)
          },
          progress: {
            ...progressStructure,
            ...project.progress
          }
        };
        setFormData(loadedForm);
        savedSnapshot.current = JSON.stringify(loadedForm);
        if (loadedProject.current !== project.id) {
          loadedProject.current = project.id;
          const entry = projectWritingTarget(project.type, location.search, project.chapters._activeWritingStep);
          if (entry) {
            setSelectedSection(entry.section); setSelectedComponent(entry.component);
            setRoadmapSection(entry.section);
          } else {
            const started = ['chapter1', 'chapter2', 'chapter3', 'chapter4', 'chapter5'].some(key => Object.values((project.chapters[key] || {}) as object).some(value => typeof value === 'string' && value.trim()));
            if (started) {
              const next = ['chapter1', 'chapter2', 'chapter3', ...(project.type === 'report' ? ['chapter4','chapter5'] : [])].flatMap(section => writingSections(project.type, section).map(([component]) => ({ section, component: String(component) }))).find(step => !getComponentContent(project.chapters, step.section, step.component));
              if (next) {
      setSelectedSection(next.section);
      setSelectedComponent(next.component);
      requestAnimationFrame(() => editorPanelRef.current?.scrollIntoView({block: 'start'}));
    }
            }
          }
        }
      }
    }
  }, [projectId, projects, getProject, location.search, isEditing, pendingEvidence]);

  useEffect(() => {
    setReviewed(sectionReviewed(latestWritingForm.current, selectedSection, selectedComponent));
    setGenerationError(null);
  }, [selectedSection, selectedComponent, projectData?.updatedAt]);

  useEffect(() => {
    if (isLoading || projectData?.id !== projectId || !projectData || pendingChanges || pendingEvidence || isSaving || isGenerating || toolsBusy || appendixBusy || pendingDraft) return;
    const search = projectWritingSearch(projectData.type, location.search, selectedSection, selectedComponent);
    if (search !== location.search.replace(/^\?/, '')) navigate({ pathname: location.pathname, search, hash: location.hash }, { replace: true });
  }, [isLoading, projectData, projectId, pendingChanges, pendingEvidence, isSaving, isGenerating, toolsBusy, appendixBusy, pendingDraft, selectedSection, selectedComponent, location.search, location.pathname, location.hash, navigate]);

  useEffect(() => {
    if (!projectId || projectData?.id !== projectId) return;
    const openSources = new URLSearchParams(location.search).get('open') === 'sources';
    setSourcesView(openSources);
    if (openSources) setOpenEvidenceSections(current => current.length ? current : ['sources-library']);
  }, [projectId, projectData?.id, location.search]);

  useEffect(() => () => { generationRequest.current++; }, []);

  useEffect(() => {
    if (isLoading) return;
    editorPanelRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }, [selectedSection, selectedComponent, isLoading]);

  useEffect(() => {
    setSupportPanelOpen(false);
    setPreparationExpanded(false);
    setShowPreparationErrors(false);
    setDraftNotices([]);
    setPendingDraft(null);
  }, [selectedSection, selectedComponent]);

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const buildFormDataWithChapterChange = (baseData: any, chapter: string, field: string, value: string) =>
    mergeActiveWriting(baseData, projectData?.type || 'proposal', chapter, field, sanitizeChapterHtml(value), false);


  const handleChapterChange = (chapter: string, field: string, value: string) => {
    setFormData(prev => buildFormDataWithChapterChange(prev, chapter, field, value));
  };

  const persistProjectFormData = async (nextFormData: any, successMessage?: string) => {
    if (!projectId || !projectData) {
      toast.error("Project data is missing. Cannot save changes.");
      return null;
    }

    const updatedProject = {
      ...projectData,
      title: nextFormData.title,
      chapters: nextFormData.chapters,
      progress: nextFormData.progress,
    };

    const savedProject = await updateProject(updatedProject);
    savedSnapshot.current = JSON.stringify(nextFormData);
    setProjectData(savedProject);
    if (successMessage) toast.success(successMessage);
    return savedProject;
  };

  const saveWriting = async (resume = { section: selectedSection, component: selectedComponent }, baseData = formData) => {
    if (saveLock.current || isGenerating || toolsBusy || appendixBusy || pendingDraft) return false;
    saveLock.current = true; setIsSaving(true); setError('');
    try {
      const value = isEditing ? sanitizeChapterHtml(temporaryContent) : selectedContent;
      let effectiveReviewed = reviewed, reviewNotice = '';
      if (reviewed && /\[\[/.test(value)) {
        effectiveReviewed = false;
        reviewNotice = 'Draft saved. Replace the bracketed placeholders before marking this section reviewed.';
      } else if (reviewed && writingWorkspace) {
        try { reviewWorkspaceSection({ ...writingWorkspace, sections: { ...writingWorkspace.sections, [selectedComponent]: { content: value, status: 'drafting' } } }, selectedComponent); }
        catch (cause) { effectiveReviewed = false; reviewNotice = `Draft saved, but review is not confirmed: ${cause instanceof Error ? cause.message : 'Check the section requirements.'}`; }
      }
      const next = mergeActiveWriting(baseData, projectData?.type || 'proposal', selectedSection, selectedComponent, value, effectiveReviewed, reviewNotice ? { section: selectedSection, component: selectedComponent } : resume);
      if (projectData?.type==='report') next.chapters=retainSimulation(next.chapters,next.title,formData.chapters);
      const saved = await persistProjectFormData(next);
      if (!saved) throw new Error('Project is unavailable. Your text has been kept.');
      if(isEditing && !recovery.pending)recovery.discard();
      setFormData(next); setIsEditing(false); setTemporaryContent(''); setReviewed(sectionReviewed(next, selectedSection, selectedComponent));
      if (reviewNotice) { setError(reviewNotice); toast.warning('Draft saved. Check the section before continuing.'); return baseData !== formData; }
      toast.success(projectSaveLabel(user?.id || '', isSupabaseConfigured), {id:'project-saved',duration:1600}); return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Save failed. Your text is still here.');
      return false;
    } finally { saveLock.current = false; setIsSaving(false); }
  };
  const handleSave = async () => {
    if (hasUnaddedReference) {
      changeEditorArea('sources');
      setOpenEvidenceSections(['references-manager']);
      setError('Finish adding or saving your reference in References manager, then save the project. Your writing and typed reference are still here.');
      return;
    }
    if (hasUnaddedSource) await handleSaveSource(); else await saveWriting();
  };
  const handleWorkingCopyBackup = () => {
    const chapters = { ...formData.chapters, [selectedSection]: { ...formData.chapters[selectedSection], [selectedComponent]: isEditing ? temporaryContent : selectedContent } };
    const blob = new Blob([JSON.stringify({ version: 'research-working-copy-1', warning: 'Unsaved working copy, not an approved manuscript. Automatic import is not provided.', title: formData.title, type: projectData?.type, chapters, exportedAt: new Date().toISOString() }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    triggerBrowserDownload(url, sanitizeFileName(`${formData.title || 'proposal'}-working-copy.json`));
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };
  const changeEditorArea = (area: 'write' | 'sources') => {
    const params = new URLSearchParams(location.search);
    if (area === 'sources') params.set('open', 'sources'); else params.delete('open');
    setSourcesView(area === 'sources');
    if (area === 'sources') setOpenEvidenceSections(['sources-library']);
    else requestAnimationFrame(() => editorPanelRef.current?.scrollIntoView({ block: 'start' }));
    navigate({ pathname: location.pathname, search: params.toString(), hash: location.hash }, { replace: true });
  };


  const handleDownload = async (format: 'pdf' | 'docx' | 'doc', compactResults=false,exportMap?:import("@/lib/appendixAssets").ExportMap) => {
    if (downloadLock.current) return;
    if (pendingChanges || pendingEvidence || isEditing || isSaving) { toast.info('Save your changes before exporting the manuscript.'); return; }
    if(appendixBusy){toast.info('Wait for the image attachment to finish or cancel it before downloading.');return;}
    if (!projectId || !user?.id || !projectData) {
      toast.error("Project ID or User ID is missing.");
      return;
    }

    downloadLock.current = true;
    const request = ++exportRequest.current;
    setIsDownloading(true);
    setDownloadFormat(format);
    setLastDownload(null);
    setDownloadProgress(10);
    setDownloadStatus('Collecting project sections...');
    const downloadToastId = toast.loading(`Preparing ${format.toUpperCase()}`, {
      description: 'Collecting the project sections.',
    });

    try {
      const saved = await readSavedProject(projectId);
      if (request !== exportRequest.current) return;
      if (!saved || saved.updatedAt !== projectData.updatedAt) throw new Error('This manuscript changed elsewhere. Reopen its saved version before exporting. Nothing has been replaced.');
      setDownloadProgress(32);
      setDownloadStatus('Applying the UHPAB document structure...');
      const report = await generateReport(projectId, user.id, projectData.type, format, {
        ...saved,
        student: user, reviewCopy, compactResults
      }, message => { if (request === exportRequest.current) { setDownloadStatus(message); toast.loading('Preparing whole manuscript PDF', { id: downloadToastId, description: message }); } },exportMap);
      if (request !== exportRequest.current) { if (report?.url) URL.revokeObjectURL(report.url); return; }
      
      if (report && report.url) {
        const fileName = `${sanitizeFileName(saved.title || 'research')}.${format}`;
        setDownloadProgress(82);
        setDownloadStatus(`Building the final ${format.toUpperCase()} file...`);
        setDownloadProgress(100);
        setDownloadStatus(`${format.toUpperCase()} download started.`);
        triggerBrowserDownload(report.url, fileName, { notify: false });
        setLastDownload({ url: report.url, fileName, warnings: report.warnings });
        window.scrollTo({ top: 0, behavior: 'smooth' });
        toast.success('Download started', {
          id: downloadToastId,
          description: `${fileName} is ready. Confirm the browser save prompt, or use the prepared download options above the workspace.`,
        });
      } else {
        throw new Error("Failed to generate report or URL is missing.");
      }
    } catch (err) {
      if (request !== exportRequest.current) return;
      console.error("Download failed:", err);
      setDownloadProgress(0);
      setDownloadStatus('');
      toast.error(exportFailure(err), { id: downloadToastId });
    } finally {
      if (request === exportRequest.current) { downloadLock.current = false; setIsDownloading(false); }
      else toast.dismiss(downloadToastId);
    }
  };

  const getGuidelineForComponent = (component: string) => {
    const structure = projectData?.type === 'report' ? reportStructure : proposalStructure;
    return structure[selectedSection]?.sections?.[component] || null;
  };

  const handleImproveWithAI = async (action = 'draft') => {
    if (isGenerating || toolsBusy || pendingDraft || readingSupport || saveLock.current || isCurrentComponentAutoFilled) return;
    if (action === 'draftWithBackground' || action === 'humanize') {
      setGenerationError({ ...writingFailure(new Error('Use the section-specific draft action. Automated rewriting is not a human review.')), action: 'draft' });
      return;
    }
    if (writingWorkspace && generationNeeds(writingWorkspace, selectedComponent).length) {
      setGenerationError({ ...writingFailure(new Error('Choose the required methodology decisions below first.')), action });
      return;
    }
    if (study.blocked && !fixedSection) {
      setGenerationError({title:'Study information needed', message:study.blocked, detail:'', retryable:false, action});
      return;
    }
    const token = ++generationRequest.current;
    const before = isEditing ? temporaryContent : selectedContent;
    const formSignature = JSON.stringify(formData);
    setIsGenerating(true); setGenerationError(null); setDraftNotices([]);
    try {
      if (import.meta.env.VITE_PRIVATE_PROPOSAL_DRAFT === 'true' && privateDraftFlow && writingWorkspace && getUhpabSectionContract(workspaceWritingContext(writingWorkspace, selectedComponent)).mode !== 'deterministic') {
        if (!privateDraftConsent) throw new Error('Approve sending this synthetic study context to the protected provider before generating.');
        if (action !== 'draft') throw new Error('This private connection currently supports section drafts. Use the saved-writing review for other changes.');
        if (pendingChanges || pendingEvidence || isEditing) throw new Error('Save the current section and study decisions before requesting a protected draft.');
        if (!supabase || !projectData || projectData.userId !== user?.id) throw new Error('Sign in to the owner of this test proposal.');
        const { createProposalDraftClient } = await import('@/lib/proposalDraftClient');
        if (!privateDraftClient.current) privateDraftClient.current = createProposalDraftClient({ url: runtimeConfig.supabaseUrl, publicKey: runtimeConfig.supabaseAnonKey,
          storage: window.localStorage, session: async () => (await supabase.auth.getSession()).data.session });
        const result = await privateDraftClient.current.draft(projectData, selectedSection, selectedComponent);
        if (token !== generationRequest.current) return;
        const current = await readSavedProject(projectId!);
        const { proposalDraftInputHash } = await import('@/lib/protectedProposalDraft');
        if (!current || await proposalDraftInputHash(current) !== result.inputHash || JSON.stringify(latestWritingForm.current) !== formSignature) throw new Error('The proposal changed while preparing this draft. The result has not replaced newer work.');
        const proposed = sanitizeChapterHtml(result.content);
        if(selectedSection==='chapter2' && selectedComponent==='introduction'){
          if(await requireOpeningFit(proposed)==='unknown') toast.info(checkManually);
          if(token!==generationRequest.current || JSON.stringify(latestWritingForm.current)!==formSignature) return;
        }
      checkDraftSources(before, proposed, formData.chapters.references?.content || "", formData.chapters._sourcesLibrary);
        const notices = [`${result.provider === 'deepseek' ? 'DeepSeek' : 'Gemini'} draft${result.recovered ? ' recovered without another generation' : ' prepared'} for your review.`, ...result.notices];
        if (before.replace(/<[^>]*>/g, '').trim()) setPendingDraft({ project: projectId!, section: selectedSection, component: selectedComponent, current: before, proposed, notices, fingerprint: formSignature });
        else { setTemporaryContent(proposed); setDraftNotices(notices); setReviewed(false); setIsEditing(true); }
        toast.success(result.recovered ? 'Saved draft recovered' : 'Draft ready for review');
        return;
      }
      let actualStudyData: unknown;
      if (import.meta.env.DEV && runtimeConfig.projectStudyJourney && projectData) {
        const { reportDraftEvidence } = await import('@/lib/researchWorkspace/studyData');
        actualStudyData = await reportDraftEvidence({ ...projectData, ...formData }, selectedSection, selectedComponent);
      }
      if (writingWorkspace) {
        const snapshot = { ...writingWorkspace, sections: { ...writingWorkspace.sections, [selectedComponent]: { ...writingWorkspace.sections[selectedComponent], content: isEditing ? temporaryContent : selectedContent } } };
        const result = await assistedChapterDraft(snapshot, selectedComponent, action as UhpabWritingAction, undefined, study,()=>token===generationRequest.current&&JSON.stringify(latestWritingForm.current)===formSignature);
        checkDraftSources(before, sanitizeChapterHtml(result.text), formData.chapters.references?.content || '', [...(formData.chapters._sourcesLibrary || []), ...result.workspace.sources]);
        if (token !== generationRequest.current) return;
        if (JSON.stringify(latestWritingForm.current) !== formSignature) throw new Error('Study details changed while generating. Your writing is unchanged; generate again using the updated details.');
        setPendingDraft({project:projectId!,section:selectedSection,component:selectedComponent,current:before,proposed:sanitizeChapterHtml(result.text),workspace:result.workspace,cited:result.cited,notices:result.notices,fingerprint:formSignature});
        return;
      }
      const writingContext: UhpabWritingContext = writingWorkspace
        ? workspaceWritingContext(writingWorkspace, selectedComponent)
        : { projectTitle: formData.title, projectType: projectData?.type || 'proposal', sectionKey: selectedSection,
            componentId: selectedComponent, componentLabel: selectedComponentMeta?.label || '',
            guidelines: getGuidelineForComponent(selectedComponent), currentDraft: before,
            knownSources: Array.isArray(formData.chapters._sourcesLibrary) ? formData.chapters._sourcesLibrary : [],
            requireEvidence: true,
            studyContext: JSON.stringify({ studyProfile: study.profile, actualStudyData: actualStudyData ? { provenance: 'Student-entered anonymized summary; not independently verified', summary: actualStudyData } : undefined }) };
      if (selectedSection === 'chapter4' && selectedComponent === 'introduction') {
        const { currentAnalysis } = await import('@/lib/responseAnalysis');
        const first = currentAnalysis(formData.chapters)[0];
        if (first) writingContext.analysedRecords = first.total + (first.skipped ?? 0);
        else toast.info('Add your actual analysed sample size and presentation methods to the preview. The planned sample was not used.');
      }
      const contract = getUhpabSectionContract(writingContext);
      const discussion=citationRule(selectedSection,selectedComponent)==='evidence';
      const papers=discussion?await prepareStudies(formData.title,selectedComponent,sourceItems,study.linkedFindings):[];
      if (token!==generationRequest.current||JSON.stringify(latestWritingForm.current)!==formSignature)return;
      if(discussion)writingContext.knownSources=papers;
      const basePrompt=buildUhpabGenerationPrompt(writingContext,action as UhpabWritingAction)+'\n'+study.prompt;
      const pack=discussion?evidencePrompt(papers,31800-basePrompt.length):null;
      const generated = contract.mode === 'deterministic'
        ? contract.fallback(writingContext)
        : await generateWriting(basePrompt+(pack?'\nUse a separate sentence for student results. Compare with relevant Chapter Two evidence.\n'+pack.text:''));
      if (token !== generationRequest.current) return;
      if (!hasUsableGeneratedContent(generated)) throw new Error('No usable draft returned. Add missing evidence or facts; your previous text is safe.');
      const proposed = sanitizeChapterHtml(normalizeUhpabGeneratedDraft(generated, writingContext));
      const cited=pack?checkedAttribution(proposed,pack.included,true):[];
      checkDraftSources(before, proposed, formData.chapters.references?.content || "", [...sourceItems,...cited]);
      if (JSON.stringify(latestWritingForm.current) !== formSignature) throw new Error('Study details changed while generating. Your writing is unchanged; generate again.');
      setPendingDraft({project:projectId!,section:selectedSection,component:selectedComponent,current:before,proposed,cited,notices:[...(cited.length?[reviewMessage(cited)]:[]),...study.review(before,proposed,cited)],fingerprint:formSignature});
    } catch (cause) {
      if (token === generationRequest.current) setGenerationError(privateDraftFlow && !isWritingPageUpdateError(cause)
        ? { title: 'Private drafting needs attention', message: cause instanceof Error ? cause.message : 'The protected draft is unavailable. Your writing is unchanged.', detail: '', retryable: false, action }
        : { ...writingFailure(cause), action });
    } finally {
      if (token === generationRequest.current) setIsGenerating(false);
    }
  };

  const handleStartEditing = () => {
    const rawContent = getComponentContent(formData.chapters, selectedSection, selectedComponent);
    const autoPreview = isAutoFilledComponent(selectedSection, selectedComponent)
      ? getAutoFilledPreview(selectedComponent, formData.title, user, projectData?.type)
      : '';
    setIsEditing(true);
    setTemporaryContent(rawContent || autoPreview);
  };

  const handleSaveContent = async () => {
    if (pendingEvidence) { await handleSave(); return; }
    await saveWriting();
  };

  const handleCancelEditing = () => {
    if(temporaryContent!==selectedContent && !window.confirm('Discard your edits to this section? Your saved project will stay unchanged.'))return;
    if(!recovery.pending)recovery.discard();
    setIsEditing(false);
    setTemporaryContent('');
    setReviewed(sectionReviewed(formData, selectedSection, selectedComponent, selectedContent));
  };
  
  // Rich text editing functions
  const formatText = (format: 'bold' | 'italic' | 'underline') => {
    if (!textareaRef.current) return;
    
    const textarea = textareaRef.current;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selectedText = temporaryContent.substring(start, end);
    
    let formattedText = '';
    let cursorOffset = 0;
    
    switch (format) {
      case 'bold':
        formattedText = `**${selectedText}**`;
        cursorOffset = 2;
        break;
      case 'italic':
        formattedText = `*${selectedText}*`;
        cursorOffset = 1;
        break;
      case 'underline':
        formattedText = `__${selectedText}__`;
        cursorOffset = 2;
        break;
    }
    
    const newContent = temporaryContent.substring(0, start) + formattedText + temporaryContent.substring(end);
    setTemporaryContent(newContent);
    
    // Set focus back and restore cursor position
    setTimeout(() => {
      textarea.focus();
      const newPosition = end + (2 * cursorOffset);
      textarea.setSelectionRange(newPosition, newPosition);
    }, 0);
  };
  
  const insertParagraph = () => {
    if (!textareaRef.current) return;
    
    const textarea = textareaRef.current;
    const start = textarea.selectionStart;
    const newContent = temporaryContent.substring(0, start) + "\n\n" + temporaryContent.substring(start);
    setTemporaryContent(newContent);
    
    setTimeout(() => {
      textarea.focus();
      const newPosition = start + 2;
      textarea.setSelectionRange(newPosition, newPosition);
    }, 0);
  };
  
  const insertIndent = (increase: boolean) => {
    if (!textareaRef.current) return;
    
    const textarea = textareaRef.current;
    const start = textarea.selectionStart;
    const text = temporaryContent;
    
    // Find the beginning of the current line
    let lineStart = start;
    while (lineStart > 0 && text[lineStart - 1] !== '\n') {
      lineStart--;
    }
    
    let newContent: string;
    if (increase) {
      // Add four spaces at the beginning of the line
      newContent = text.substring(0, lineStart) + '    ' + text.substring(lineStart);
      setTemporaryContent(newContent);
      setTimeout(() => {
        textarea.focus();
        const newPosition = start + 4;
        textarea.setSelectionRange(newPosition, newPosition);
      }, 0);
    } else {
      // Remove up to four spaces from beginning of line if they exist
      const linePrefix = text.substring(lineStart, lineStart + 4);
      const spacesToRemove = linePrefix.match(/^ {1,4}/)?.[0].length || 0;
      
      if (spacesToRemove > 0) {
        newContent = text.substring(0, lineStart) + text.substring(lineStart + spacesToRemove);
        setTemporaryContent(newContent);
        setTimeout(() => {
          textarea.focus();
          const newPosition = Math.max(lineStart, start - spacesToRemove);
          textarea.setSelectionRange(newPosition, newPosition);
        }, 0);
      }
    }
  };
  
  const alignText = (align: 'left' | 'center' | 'right') => {
    if (!textareaRef.current) return;
    
    const textarea = textareaRef.current;
    const start = textarea.selectionStart;
    const text = temporaryContent;
    
    // Find the current line
    let lineStart = start;
    while (lineStart > 0 && text[lineStart - 1] !== '\n') {
      lineStart--;
    }
    
    let lineEnd = start;
    while (lineEnd < text.length && text[lineEnd] !== '\n') {
      lineEnd++;
    }
    
    const currentLine = text.substring(lineStart, lineEnd);
    const trimmedLine = currentLine.trim();
    
    let formattedLine = '';
    switch (align) {
      case 'left':
        // Remove any existing center/right alignment
        formattedLine = trimmedLine;
        break;
      case 'center':
        formattedLine = '<div style="text-align:center">' + trimmedLine + '</div>';
        break;
      case 'right':
        formattedLine = '<div style="text-align:right">' + trimmedLine + '</div>';
        break;
    }
    
    const newContent = text.substring(0, lineStart) + formattedLine + text.substring(lineEnd);
    setTemporaryContent(newContent);
    
    setTimeout(() => {
      textarea.focus();
      const newPosition = lineStart + formattedLine.length;
      textarea.setSelectionRange(newPosition, newPosition);
    }, 0);
  };

  // Add section to recent when edited
  const addToRecent = (section: string, component: string, label: string) => {
    setRecentSections(prev => {
      const newRecent = prev.filter(
        item => !(item.section === section && item.component === component)
      );
      return [{
        section,
        component,
        label,
        timestamp: new Date()
      }, ...newRecent].slice(0, 5); // Keep last 5 edited sections
    });
  };

  // Get section label
  const getSectionLabel = (section: string) => {
    switch (section) {
      case 'preliminaryPages': return 'Preliminary Pages';
      case 'chapter1': return 'Chapter One: Introduction';
      case 'chapter2': return 'Chapter Two: Literature review';
      case 'chapter3': return 'Chapter Three: Methodology';
      case 'chapter4': return 'Chapter Four: Findings';
      case 'chapter5': return 'Chapter Five: Discussion';
      case 'references': return 'References';
      case 'appendices': return 'Appendices';
      default: return section;
    }
  };

  const getDeferredPageMilestone = (componentId: string) => {
    if (projectData?.type !== 'report') return 'Chapter Three';
    if (['viiListOfTablesPicturesAndFigures', 'listOfTables', 'listOfFigures'].includes(componentId)) {
      return 'Chapter Four';
    }
    if (['xAbstract', 'abstract', 'tableOfContents', 'viTableOfContents'].includes(componentId)) {
      return 'Chapter Five';
    }
    return 'Chapter Three';
  };

  const isFinalPageDeferred = (section: string, componentId: string) => {
    if (section !== 'preliminaryPages' || !deferredFinalPageIds.has(componentId)) return false;

    if (projectData?.type !== 'report') return (formData.progress.chapter3 || 0) < 70;
    if (['viiListOfTablesPicturesAndFigures', 'listOfTables', 'listOfFigures'].includes(componentId)) {
      return (formData.progress.chapter4 || 0) < 70;
    }
    if (['xAbstract', 'abstract', 'tableOfContents', 'viTableOfContents'].includes(componentId)) {
      return (formData.progress.chapter5 || 0) < 70;
    }
    return (formData.progress.chapter3 || 0) < 70;
  };

  const isComponentDone = (section: string, component: string) => {
    return sectionReviewed(formData, section, component, getComponentContent(formData.chapters, section, component) || (isAutoFilledComponent(section, component) ? getAutoFilledPreview(component, formData.title, user, projectData?.type) : ''));
  };

  const getComponentStatus = (section: string, component: string) => {
    if (isFinalPageDeferred(section, component) && !isComponentDone(section, component)) return 'Finish later';
    if (section === selectedSection && component === selectedComponent && isEditing) return 'Drafting';
    if (isComponentDone(section, component)) return 'Reviewed';
    if (isAutoFilledComponent(section, component)) {
      const preview = getComponentContent(formData.chapters, section, component) || getAutoFilledPreview(component, formData.title, user, projectData?.type);
      return component === 'titlePage' && /\[\[/.test(preview) ? 'Add cover details' : 'Ready to review';
    }
    const step = plan.steps.find(s => s.section === section && s.component === component);
    if (step && step.status !== 'Empty') return step.status;
    return 'Not started';
  };

  const getSectionHelperBadge = (section: string) => {
    if (section === 'references') return 'APA tools';
    if (section === 'chapter4') return 'Tables + charts';
    if (section === 'preliminaryPages') return 'Auto later';
    return '';
  };

  const getComponentsForSection = (data: any) => {
    const sectionEntries = data?.sections ? Object.entries(data.sections) : [];
    const entries = sectionEntries.length ? sectionEntries : [['content', data]];
    return entries.filter(([id]) => id !== 'researchObjectives').map(([id, content]: [string, any]) => ({
      id,
      label: content?.title || data?.title || id,
      description: content?.description || data?.description || ''
    }));
  };

  const selectComponent = async (section: string, component: string) => {
    if (isGenerating || isSaving || toolsBusy || pendingDraft || appendixBusy || readingSupport) return;
    if (pendingEvidence) { toast.info('Finish adding your source or reference before switching sections.'); return; }
    if (pendingChanges && !await saveWriting({ section, component })) {
      setRoadmapVisible(false);
      return;
    }
    if (/commitment|authorization|copyright/i.test(component)) { toast.info('This page is no longer part of the student document.'); return; }
    setSelectedSection(section);
    setSelectedComponent(component);
    setToolsOpen(false);
    setRoadmapOpen(true);
    roadmapSelectionPending.current = roadmapVisible;
    setRoadmapVisible(false);
    setIsEditing(false);
    setTemporaryContent('');
    requestAnimationFrame(() => {
      editorPanelRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    });
    return true;
  };

  const planBusy = isSaving || isGenerating || toolsBusy || appendixBusy || readingSupport || !!pendingDraft || pendingEvidence;
  const openPlanStep = ({ section, component }: PlanStep) => {
    if (!planBusy) void selectComponent(section, component);
  };

  const renderSectionCard = (section: string, components: any[]) => {
    const expanded = roadmapSection === section && roadmapOpen;
    const completed = components.filter(comp => isComponentDone(section, comp.id)).length;
    return <section key={section} className="border-b py-1">
      <button type="button" className="flex min-h-12 w-full items-center justify-between gap-3 py-3 text-left" aria-expanded={expanded} aria-controls={`roadmap-${section}`}
        disabled={isSaving || isGenerating}
        onClick={() => {
          if (roadmapSection === section) setRoadmapOpen(value => !value);
          else { setRoadmapSection(section); setRoadmapOpen(true); }
        }}>
        <span className="min-w-0"><span className="block text-sm font-semibold">{getSectionLabel(section)}</span>
        <span className="text-xs text-muted-foreground">{completed}/{components.length} reviewed</span></span>
        <ChevronDown aria-hidden="true" className={cn('h-4 w-4 shrink-0 transition-transform motion-reduce:transition-none', expanded && 'rotate-180')} />
      </button>
      {expanded && <div id={`roadmap-${section}`} className="space-y-1 pb-3">
        {components.map(comp => <Button key={comp.id} variant={selectedSection === section && selectedComponent === comp.id ? 'secondary' : 'ghost'} aria-current={selectedSection === section && selectedComponent === comp.id ? 'step' : undefined}
          className="h-auto min-h-11 w-full justify-start whitespace-normal border-l-2 border-transparent px-3 py-2 text-left text-sm aria-[current=step]:border-primary aria-[current=step]:bg-primary/10 aria-[current=step]:text-primary"
          disabled={planBusy} onClick={() => selectComponent(section, comp.id)}>
          <span><span className="block">{comp.label}</span><span className="block text-xs font-normal text-muted-foreground">{getComponentStatus(section, comp.id)}</span></span>
        </Button>)}
      </div>}
    </section>;
  };
  if (isLoading || (!projectData && projects.some(project => project.id === projectId && project.userId === user?.id))) {
    return (
      <DashboardLayout>
        <WorkspacePage width="wide">
          <WorkspaceEmptyState
            icon={<Loader2 className="h-5 w-5 animate-spin" />}
            title="Loading project editor"
            description="Your writing workspace is being prepared."
          />
        </WorkspacePage>
      </DashboardLayout>
    );
  }

  // If project not found
  if (loadError) {
    return <DashboardLayout><WorkspacePage><WorkspaceEmptyState tone="danger" icon={<AlertCircle size={22} />}
      title="Project could not be loaded" description={loadError} actions={<Button onClick={reloadProjects}>Try loading again</Button>} /></WorkspacePage></DashboardLayout>;
  }

  if (!projectData && !isLoading) {
    return (
      <DashboardLayout>
        <WorkspacePage width="wide">
          <WorkspaceEmptyState
            tone="warning"
            icon={<FileText className="h-5 w-5" />}
            title="Project not found"
            description="The project you are trying to edit does not exist or has been deleted."
            actions={<Button onClick={() => navigate('/projects')}>Back to projects</Button>}
          />
        </WorkspacePage>
      </DashboardLayout>
    );
  }

  // Get structure based on project type
  const structure = projectData?.type === 'proposal' ? proposalStructure : reportStructure;

  // Get current section components
  const getCurrentSectionComponents = () => {
    if (!structure || !selectedSection) return [];
    
    const section = structure[selectedSection as keyof typeof structure];
    if (!section) return [];
    
    return getComponentsForSection(section);
  };

  const sectionComponents = getCurrentSectionComponents();
  const selectedComponentMeta = sectionComponents.find(c => c.id === selectedComponent);
  const writingWorkspace = projectChapterWorkspace(formData, projectData?.type || 'proposal', selectedSection, user?.id);
  const currentNeeds = writingWorkspace ? generationNeeds(writingWorkspace, selectedComponent) : [];
  const fixedSection = !!writingWorkspace && getUhpabSectionContract(workspaceWritingContext(writingWorkspace, selectedComponent)).mode === 'deterministic';
  const updateStudyWorkspace = (next: NonNullable<typeof writingWorkspace>) => {
    setReviewed(false);
    setGenerationError(null);
    setFormData(prev => updateProjectStudyWorkspace(prev, next));
  };
  const isCurrentComponentAutoFilled = isAutoFilledComponent(selectedSection, selectedComponent);
  const selectedContent =
    getComponentContent(formData.chapters, selectedSection, selectedComponent) ||
    (['viiListOfTablesPicturesAndFigures', 'listOfTables', 'listOfFigures'].includes(selectedComponent)
      ? buildTablesFiguresListHtml(Array.isArray(formData.chapters?._tableFigureRegister) ? formData.chapters._tableFigureRegister : [])
      : '') ||
    (isCurrentComponentAutoFilled ? getAutoFilledPreview(selectedComponent, formData.title, user, projectData?.type) : '');
  const workflowSteps = getWorkflowOrder(projectData?.type || 'proposal')
    .filter((section) => structure[section as keyof typeof structure])
    .flatMap((section) => {
      const data = structure[section as keyof typeof structure] as any;
      return getComponentsForSection(data).map((component) => ({
        section,
        component: component.id,
        label: component.label,
        sectionLabel: getSectionLabel(section),
        deferred: isFinalPageDeferred(section, component.id)
      }));
    });
  const currentStepIndex = workflowSteps.findIndex(
    (step) => step.section === selectedSection && step.component === selectedComponent
  );
  const currentStep = currentStepIndex >= 0 ? workflowSteps[currentStepIndex] : workflowSteps[0];
  const searchWords=sectionSearch.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matchingSteps=searchWords.length ? workflowSteps.filter(step=>{
    const text=[step.sectionLabel,step.label,step.component,step.section].join(' ').toLowerCase();
    return searchWords.every(word=>text.includes(word));
  }) : [];
  const guide = sectionGuidance(writingWorkspace ? workspaceWritingContext(writingWorkspace,selectedComponent) : {projectTitle:formData.title,projectType:projectData?.type || 'proposal',sectionKey:selectedSection,componentId:selectedComponent,componentLabel:selectedComponentMeta?.label || '',guidelines:getGuidelineForComponent(selectedComponent)});
  const upcoming = currentStepIndex >= 0 ? workflowSteps[currentStepIndex + 1] : undefined;
  const canPreviousStep = currentStepIndex > 0;
  const canNextStep = currentStepIndex >= 0 && currentStepIndex < workflowSteps.length - 1;

  const goToWorkflowStep = (index: number) => {
    const nextStep = workflowSteps[index];
    if (!nextStep) return;
    selectComponent(nextStep.section, nextStep.component);
  };

  const handleSaveAndNext = async () => {
    if (pendingEvidence) { await handleSave(); return; }
    const next = workflowSteps[currentStepIndex + 1];
    if (!await saveWriting(next ? { section: next.section, component: next.component } : undefined)) return;
    addToRecent(selectedSection, selectedComponent, selectedComponentMeta?.label || '');
    if (next) { setSelectedSection(next.section); setSelectedComponent(next.component); }
  };


  const updateReferencesContent = (content: string, items?: any[]) => {
    if (selectedSection === 'references') setReviewed(false);
    setFormData(prev => ({
      ...prev,
      chapters: {
        ...prev.chapters,
        references: {
          ...(prev.chapters?.references || {}),
          content,
          ...(items ? { items } : {})
        }
      }
    }));
  };

  const syncReferenceItems = (id: string, items: any[]) => {
    const references = formData.chapters.references;
    const previous = references.items.find((item: {id: string}) => item.id === id);
    const replacement = items.find(item => item.id === id);
    const updated = previous && replaceReferenceEntry(references.content || '', previous.reference, replacement?.reference);
    if (typeof updated !== 'string') {
      toast.info('This entry changed in the manuscript. Edit the References section directly to preserve your other sources.');
      return false;
    }
    updateReferencesContent(updated, items);
    return true;
  };

  const appendReference = (reference: string, sourceType: string, acceptedOld = false, notify = true) => {
    const current = formData.chapters?.references?.content || '';
    const currentItems = Array.isArray(formData.chapters?.references?.items)
      ? formData.chapters.references.items
      : [];
    const cleanReference = reference.trim();
    const doi = doiIn(cleanReference);
    const duplicateDoi = doi && parseResearchReferences(stripHtmlWithBreaks(current)).some(entry => doiIn(entry.text) === doi);
    if (duplicateDoi || !cleanReference || hasProjectReference(formData.chapters?.references, cleanReference)) {
      if (notify) toast.info('This reference is already in the project.');
      return false;
    }
    updateReferencesContent(
      `${current}${makeReferenceParagraph(cleanReference)}`,
      [...currentItems, buildReferenceItem(cleanReference, sourceType, acceptedOld)]
    );
    if (notify) toast.info('Reference added to your draft. Save the project to keep it.');
    return true;
  };

  const handleInsertCitation = () => {
    const author = citationDraft.author.trim();
    const year = citationDraft.year.trim();
    if (!author || !validCitationYear(year)) {
      toast.info('Enter an author or organization and a year, for example 2021 or n.d.');
      return;
    }

    const citation = `(${author}, ${year})`;
    if (!isEditing) {
      setIsEditing(true);
      setTemporaryContent(appendManualCitation(selectedContent, author, year));
    } else {
      setTemporaryContent(prev => appendManualCitation(prev, author, year));
    }
    setReviewed(false);
    changeEditorArea('write');
    toast.success(`Inserted citation ${citation}`);
  };

  const handleAddReferencePlaceholder = (key: string) => {
    const placeholder = buildReferencePlaceholderFromKey(key);
    appendReference(placeholder, 'placeholder');

  };

  const handleAddAllReferencePlaceholders = async () => {
    if (!missingReferenceKeys.length) {
      toast.success('All detected citations already have matching reference entries.');
      return;
    }

    const currentItems = Array.isArray(formData.chapters?.references?.items)
      ? formData.chapters.references.items
      : [];
    const content = formData.chapters.references?.content || '';
    const additions = [...new Set(missingReferenceKeys.map(buildReferencePlaceholderFromKey))]
      .filter(value => !hasProjectReference(formData.chapters.references, value))
      .map(value => buildReferenceItem(value, 'placeholder'));
    if (!additions.length) { toast.info('These reminders are already in your draft.'); return; }
    updateReferencesContent(content + additions.map(item => makeReferenceParagraph(item.reference)).join(''), [...currentItems, ...additions]);
    toast.info('Reminders added to the draft. Replace each with a real reference before submission.');
  };

  const handleRepairDocument = () => {
    if (isEditing) { toast.info('Finish editing this section before opening manuscript corrections.'); return; }
    setCorrectionOpen(true);
  };


  const handleAddManualReference = () => {
    const reference = manualReference.trim();
    if (!reference || reference.length < 12) {
      toast.info('Paste or type the full APA reference first.');
      return;
    }
    if (!appendReference(reference, 'manual')) return;
    setManualReference('');

  };

  const handleStartEditReference = (item: any) => {
    if (String(item.id).startsWith('legacy-')) {
      toast.info('Legacy references can be edited by adding a fresh manual reference, then deleting old text later.');
      return;
    }
    setEditingReferenceId(item.id);
    setEditingReferenceText(item.reference);
  };

  const handleSaveReferenceEdit = () => {
    const nextText = editingReferenceText.trim();
    if (!editingReferenceId || nextText.length < 12) {
      toast.info('Keep the full APA reference before saving.');
      return;
    }
    const currentItems = Array.isArray(formData.chapters?.references?.items)
      ? formData.chapters.references.items
      : [];
    if (!syncReferenceItems(editingReferenceId, currentItems.map((item: any) => item.id === editingReferenceId
      ? { ...item, reference: nextText, year: getReferenceYear(nextText) }
      : item
    ))) return;
    setEditingReferenceId(null);
    setEditingReferenceText('');
    toast.success('Reference updated.');
    toast.info('Save the project to keep your changes.');
  };

  const handleDeleteReference = (id: string) => {
    if (String(id).startsWith('legacy-')) {
      toast.info('This old reference is stored as plain text. Add structured references from now on for edit/delete controls.');
      return;
    }
    const currentItems = Array.isArray(formData.chapters?.references?.items)
      ? formData.chapters.references.items
      : [];
    if (!syncReferenceItems(id, currentItems.filter((item: any) => item.id !== id))) return;
    toast.success('Reference deleted.');
    toast.info('Save the project to keep your changes.');
  };

  const handleInsertCitationFromReference = (item: {reference: string}) => {
    if (!citationAllowed) return;
    const match = item.reference.match(/^(.+?)\s*\(((?:19|20)\d{2}[a-z]?|n\.d\.)\)/i);
    if (!match) { toast.info('Check the author and date before citing this reference.'); return; }
    const names = match[1].trim().replace(/\.$/, '');
    const parsed = citationByline(match[1]);
    const author = parsed || names.split(',')[0].trim();
    if (!parsed && (names.includes('&') || /,\s*[A-Z][.].*,\s*[A-Z]/.test(names))) {
      setCitationDraft(prev => ({...prev, author: '', year:match[2]}));
      toast.info('Enter the author names for this multi-author work in Insert citation.');
      return;
    }
    const insert = (value: string) => appendManualCitation(value, author, match[2]);
    setTemporaryContent(insert(isEditing ? temporaryContent : selectedContent));
    setIsEditing(true);
    setReviewed(false);
    changeEditorArea('write');
    toast.success('Citation added. Check it against the source before saving.');
  };

  const tableFigureItems = Array.isArray(formData.chapters?._tableFigureRegister)
    ? formData.chapters._tableFigureRegister
    : [];

  const sourceItems = Array.isArray(formData.chapters?._sourcesLibrary)
    ? formData.chapters._sourcesLibrary
    : [];

  const syncSourceItems = (items: any[]) => {
    setFormData(prev => ({
      ...prev,
      chapters: {
        ...prev.chapters,
        _sourcesLibrary: items
      }
    }));
  };

  const handleSaveSource = async () => {
    if (!sourceDraft.title.trim() && !sourceDraft.doi.trim() && !sourceDraft.url.trim() && !sourceDraft.apaReference.trim()) {
      toast.info('Add a title, DOI, URL, or APA reference first.');
      return;
    }
    if (sourceDraft.intendedUse==='literatureIntroduction' && (!sourceDraft.notes.trim() || !sourceDraft.authors.trim() || !sourceDraft.year.trim())) {
      toast.info('For 2.0, add the author, publication year and a finding about the outcome you are studying.');
      return;
    }
    const source = buildSourceItem(sourceDraft);
    const next = { ...formData, chapters: { ...formData.chapters, _sourcesLibrary: [source, ...sourceItems] } };
    if (!await saveWriting(undefined, next)) return;
    setSourceDraft({
      title: '',
      authors: '',
      year: '',
      sourceType: 'article',
      doi: '',
      url: '',
      apaReference: '',
      notes: '',
      intendedUse: sourceDraft.intendedUse
    });
    setOpenEvidenceSections(values => Array.from(new Set([...values, 'sources-library'])));
  };

  const handleDeleteSource = (id: string) => {
    syncSourceItems(sourceItems.filter((source: any) => source.id !== id));
    toast.info('Save the project to keep your changes.');
  };

  const handleAddSourceToReferences = (source: any) => {
    appendReference(source.apaReference || buildApaFromSource(source), source.sourceType, source.acceptedOld);
  };

  const handleInsertSourceCitation = (source: any) => {
    const citation = source.citationText || makeCitationText(source);
    setReviewed(false);
    if (!isEditing) {
      setIsEditing(true);
      setTemporaryContent(`${selectedContent} ${escapeHtml(citation)}`);
    } else {
      setTemporaryContent(prev => `${prev} ${escapeHtml(citation)}`);
    }
    appendReference(source.apaReference || buildApaFromSource(source), source.sourceType, source.acceptedOld, false);
    toast.success(`Inserted ${citation} with its matching reference. Save the project to keep both.`);
    changeEditorArea('write');
  };

  const copySearchString = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success('Search string copied.');
    } catch {
      toast.info(value);
    }
  };

  const toggleReferenceAcceptedOld = (id: string) => {
    const currentItems = Array.isArray(formData.chapters?.references?.items)
      ? formData.chapters.references.items
      : [];
    updateReferencesContent(
      formData.chapters?.references?.content || '',
      currentItems.map((item: any) => item.id === id ? { ...item, acceptedOld: !item.acceptedOld } : item)
    );
  };

  const handleAddTableFigure = () => {
    const title = assetDraft.title.trim();
    if (!title) {
      toast.info('Add a short table or figure title first.');
      return;
    }
    const sameTypeCount = tableFigureItems.filter((item: any) => item.type === assetDraft.type).length;
    const item = {
      id: crypto.randomUUID?.() || `${Date.now()}`,
      type: assetDraft.type,
      number: `${assetDraft.type} 4.${sameTypeCount + 1}`,
      title,
      objectiveKey: assetDraft.objectiveKey,
      note: assetDraft.note.trim(),
      imageName: assetDraft.imageName.trim()
    };
    setFormData(prev => ({
      ...prev,
      chapters: {
        ...prev.chapters,
        _tableFigureRegister: [...tableFigureItems, item]
      }
    }));
    setAssetDraft({ type: assetDraft.type, title: '', objectiveKey: assetDraft.objectiveKey, note: '', imageName: '' });
    toast.success(`${item.number} added.`);
    toast.info('Save the project to keep your changes.');
  };

  const handleRemoveTableFigure = (id: string) => {
    setFormData(prev => ({
      ...prev,
      chapters: {
        ...prev.chapters,
        _tableFigureRegister: tableFigureItems.filter((item: any) => item.id !== id)
      }
    }));
    toast.info('Save the project to keep your changes.');
  };

  const handleInsertAssetCaption = (item: any) => {
    const caption = item.rows?.length ? buildResultTableHtml(item) : buildAssetCaptionHtml(item);
    if (!isEditing) {
      setIsEditing(true);
      setTemporaryContent(`${selectedContent}${selectedContent ? '<p><br/></p>' : ''}${caption}`);
    } else {
      setTemporaryContent(prev => `${prev}${prev ? '<p><br/></p>' : ''}${caption}`);
    }
    toast.success(`${item.number} inserted into this section.`);
    editorPanelRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  };

  const updateResultRow = (index: number, field: 'label' | 'frequency', value: string) => {
    setResultDraft(prev => ({
      ...prev,
      rows: prev.rows.map((row, rowIndex) => rowIndex === index ? { ...row, [field]: value } : row)
    }));
  };

  const addResultRow = () => {
    setResultDraft(prev => ({
      ...prev,
      rows: [...prev.rows, { label: '', frequency: '' }]
    }));
  };

  const removeResultRow = (index: number) => {
    setResultDraft(prev => ({
      ...prev,
      rows: prev.rows.filter((_, rowIndex) => rowIndex !== index)
    }));
  };

  const handleApplyResultPaste = () => {
    const rows = parseCounts(resultPaste);
    if (rows.length < 2) {
      toast.error('Use two columns: unique category and a whole count. Omit the header and totals. No rows were changed.');
      return;
    }
    setResultDraft(prev => ({ ...prev, rows }));
    setResultPaste('');
    toast.success('Pasted result rows applied.');
  };

  const resultRows = resultData(resultDraft.rows);
  const planned = projectData?.type==='report' && ['chapter1','chapter2','chapter3'].includes(selectedSection)
    ? plannedPhrases((isEditing ? temporaryContent : selectedContent) || '') : [];
  const objectiveTexts = reviewObjectives(formData.chapters);
  const resultTotal = resultRows.reduce((sum, row) => sum + row.frequency, 0);

  const registerResult = (resultDraft:{title:string;objectiveKey:string;chartType:string}, resultRows:ReturnType<typeof resultData>, resultTotal:number, note?:string, linkedObjective?:string) => {
    const title = resultDraft.title.trim();
    if (!title) {
      toast.info('Add a short result title first.');
      return;
    }
    if (resultRows.length < 2 || resultTotal <= 0) {
      toast.error('Enter at least two distinct categories, whole counts and a positive total.');
      return;
    }
    if (resultDraft.chartType!=='table' && (resultRows.length>10 || resultRows.some(r=>r.label.length>38))) {
      toast.error('Choose Table only for more than 10 categories or labels longer than 38 characters.');
      return;
    }

    const nextItems = [...tableFigureItems];
    const nextNumber = (type:string) => type+' 4.'+(1+Math.max(0,...nextItems.map((i:any)=>i.type===type ? Number(String(i.number).split('.').pop())||0 : 0)));
    const tableNumber = nextNumber('Table');
    const interpretation = note || getResultInterpretation(resultRows, title);
    const tableItem = {
      id: crypto.randomUUID?.() || `${Date.now()}-table`,
      type: 'Table',
      number: tableNumber,
      title,
      objectiveKey: resultDraft.objectiveKey,
      ...(linkedObjective ? {linkedObjective} : {}),
      note: interpretation,
      imageName: '',
      chartType: resultDraft.chartType,
      rows: resultRows,
      total: resultTotal
    };
    if(resultDraft.chartType.startsWith('table')) nextItems.push(tableItem);

    if (shouldCreateChartFigure(resultDraft.chartType)) {
      const figureNumber = nextNumber('Figure');
      nextItems.push({
        id: crypto.randomUUID?.() || `${Date.now()}-figure`,
        type: 'Figure',
        number: figureNumber,
        title: `${resultDraft.chartType.includes('pie') ? 'Pie chart' : 'Bar graph'} showing ${title.toLowerCase()}`,
        objectiveKey: resultDraft.objectiveKey,
      ...(linkedObjective ? {linkedObjective} : {}),
        note: interpretation,
        imageName: '',
        tableId: resultDraft.chartType.startsWith('table') ? tableItem.id : null,
        chartType: resultDraft.chartType.includes('pie') ? 'pie' : 'bar',
        rows: resultRows,
        total: resultTotal
      });
    }

    setFormData(prev => ({
      ...prev,
      chapters: {
        ...prev.chapters,
        _tableFigureRegister: nextItems
      }
    }));
    return true;
  };
  const handleAddResultItem = () => {
    if(!registerResult(resultDraft,resultRows,resultTotal))return;
    setResultDraft({
      title: '',
      objectiveKey: resultDraft.objectiveKey,
      chartType: resultDraft.chartType,
      rows: [
        { label: 'Yes', frequency: '' },
        { label: 'No', frequency: '' }
      ]
    });
    toast.success('Chapter 4 result added with percentages.');
    toast.info('Save the project to keep your changes.');
  };

  const getPageMeta = () => {
    const isPreliminary = selectedSection === 'preliminaryPages';
    const selectedLabel = selectedComponentMeta?.label || currentStep?.label || '';

    if (isPreliminary) {
      const prelimComponents = getComponentsForSection(structure.preliminaryPages);
      const prelimIndex = prelimComponents.findIndex((component) => component.id === selectedComponent);
      const isTitlePage = selectedComponent === 'titlePage';
      return {
        pageNumberKind: isTitlePage ? 'none' as const : 'roman' as const,
        pageNumber: isTitlePage || prelimIndex <= 0 ? undefined : toRoman(prelimIndex),
        sectionTitle: isTitlePage ? undefined : selectedLabel,
        isTitlePage,
        isPreliminary: true,
        continuesFromPrevious: false
      };
    }

    let wordsBefore = 0;
    let previousPages = 0;
    let currentChapterWords = 0;
    for (const step of workflowSteps) {
      if (step.section === selectedSection && step.component === selectedComponent) break;
      if (step.section === 'preliminaryPages') continue;
      if (step.section === selectedSection) wordsBefore += chapterWords.get(step.section+'.'+step.component) ?? 0;
    }
    for (const section of getWorkflowOrder(projectData?.type || 'proposal')) {
      if (section === selectedSection) break;
      if (section === 'preliminaryPages') continue;
      currentChapterWords = getComponentsForSection(structure[section]).reduce((sum, comp) => sum + (chapterWords.get(section+'.'+comp.id) ?? 0), 0);
      previousPages += Math.max(1, Math.ceil(currentChapterWords / 300));
    }
    const estimatedPage = previousPages + Math.max(1, Math.floor(wordsBefore / 300) + 1);
    const continuesFromPrevious = wordsBefore > 0 && wordsBefore % 300 !== 0;
    const sectionData = structure[selectedSection as keyof typeof structure] as any;

    return {
      pageNumberKind: 'arabic' as const,
      pageNumber: String(estimatedPage),
      chapterTitle: selectedSection.startsWith('chapter') ? sectionData?.title : undefined,
      sectionTitle: selectedLabel,
      parentTitle: selectedSection === 'chapter1' && ['generalObjective', 'specificObjectives', 'researchQuestions'].includes(selectedComponent) ? '1.3 Research Objectives' : undefined,
      isTitlePage: false,
      isPreliminary: false,
      continuesFromPrevious
    };
  };

  const pageMeta = getPageMeta();
  const documentArtifactSections = isEditing || !['references','appendices'].includes(selectedSection) ? [] : Object.entries(formData.chapters || {})
    .filter(([section]) => section !== 'references' && !section.startsWith('_'))
    .flatMap(([section, sectionData]: [string, any]) => {
      if (!sectionData || typeof sectionData !== 'object' || Array.isArray(sectionData)) return [];
      return Object.entries(sectionData)
        .filter(([, value]) => typeof value === 'string' && hasDocumentArtifacts(value))
        .map(([component]) => {
          const componentMeta = getComponentsForSection((structure as any)[section])?.find((item) => item.id === component);
          return `${getSectionLabel(section)}: ${componentMeta?.label || component}`;
        });
    });
  const documentArtifactCount = documentArtifactSections.length;
  const visibleReferences = mappedReferences.filter(({item,uses,warnings}) => item.id === editingReferenceId ||
    (item.reference.toLowerCase().includes(referenceSearch.trim().toLowerCase()) &&
      (referenceFilter==='all' || (referenceFilter==='issues' ? warnings.length : !uses.length))));
  const openCitationSection = async (step: {section:string;component:string}) => {
    if(await selectComponent(step.section,step.component)) changeEditorArea('write');
  };
  const projectYear = new Date(projectData?.createdAt || Date.now()).getFullYear();
  const researchYear = Number(formData.chapters?._researchYear) || projectYear;
  const oldReferenceEntries = referenceEntries.filter((item: any) => {
    const year = Number(item.year || getReferenceYear(item.reference));
    return year && year < researchYear - 10;
  });
  const chapterLabel = getSectionLabel(selectedSection);
  const [chapterName, ...chapterTopic] = chapterLabel.split(':');
  const selectedSectionLabel = selectedComponentMeta?.label || getSectionLabel(selectedSection);
  const evidenceSearchStrings = generateEvidenceSearchStrings(formData.title || projectData?.title || '', selectedSectionLabel);
  const citationAllowed = selectedSection.startsWith('chapter') && !fixedSection && !isCurrentComponentAutoFilled && guide.citationPolicy !== 'none';
  const showEvidenceTools = sourcesView || selectedSection === 'references' || selectedSection === 'chapter5';
  const showSpecialSupportTools = selectedSection === 'references' || (selectedSection === 'chapter4' && projectData?.type === 'report');
  const shouldShowSupportPanel = sourcesView || showSpecialSupportTools || (showEvidenceTools && supportPanelOpen);

  return (
    <DashboardLayout>
      <WorkspacePage width="wide" dockPadding={sourcesView ? 'standard' : 'none'} className={cn("writing-page space-y-3", !sourcesView && "manuscript-workspace")}>
        <ProjectWorkspaceNav project={{ id: projectId!, title: formData.title, type: projectData.type }} active={sourcesView ? 'sources' : 'write'}
          busy={isSaving || isGenerating || toolsBusy || appendixBusy || !!pendingDraft} unsaved={pendingChanges || pendingEvidence}
          onEditorArea={changeEditorArea}/>
        {!sourcesView && projectData.type==='report' && isSupabaseConfigured && <FullReport key={projectId} title={formData.title} chapters={formData.chapters}
          onNavigate={async (section,key)=>{if(await selectComponent(section,key))changeEditorArea('write');}}
          disabled={planBusy||pendingChanges||isEditing||isDownloading||!!recovery.pending}
          save={async draft=>{
            if(saveLock.current)throw Error('Wait for the current save to finish.');
            saveLock.current=true;setIsSaving(true);
            try {
              const next={...formData,title:draft.title,chapters:retainSimulation(draft.chapters,draft.title,formData.chapters)};
              if(!await persistProjectFormData(next))throw Error('Project unavailable.');
              setFormData(next);setReviewed(sectionReviewed(next,selectedSection,selectedComponent));
            }finally{saveLock.current=false;setIsSaving(false)}
          }}/>}
        {!sourcesView && projectData.type==='report' && <ResultChanges chapters={formData.chapters} plan={plan} open={openPlanStep} disabled={planBusy}/>}
        {user && reviewParams.get('assignment') && reviewParams.get('correction') &&
          <SupervisorCorrection assignment={reviewParams.get('assignment')!} thread={reviewParams.get('correction')!}
            project={projectData.id} owner={user.id} section={selectedSection+'.'+selectedComponent} disabled={planBusy || pendingChanges}/>}
        <header className="writing-controls min-w-0">
          <h1 className={sourcesView ? 'mb-2 text-xl font-semibold' : 'sr-only'}>{sourcesView ? 'Project sources' : projectData.type === 'proposal' ? 'Write proposal' : 'Write report'}</h1>
          <details ref={titleTools} className="min-w-0">
            <summary className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md text-sm focus-visible:ring-2 focus-visible:ring-ring">
              <span className="min-w-0 flex-1 truncate font-medium" title={formData.title}>{formData.title || 'Untitled project'}</span>
              <span className="flex shrink-0 items-center gap-1.5 font-medium text-primary"><Pencil size={14} aria-hidden="true" />Title &amp; export<ChevronDown size={16} aria-hidden="true" className="[[open]>summary_&]:rotate-180" /></span>
            </summary>
            <div className="space-y-3 rounded-lg border bg-card p-3">
              <WorkspaceTextField
                id="editor-project-title"
                label="Project title"
                rows={3}
                value={formData.title}
                disabled={isSaving || isGenerating || toolsBusy || appendixBusy || !!pendingDraft}
                onChange={(e) => handleInputChange('title', e.target.value)}
                className="min-h-40 sm:min-h-28"
              />
              <ManuscriptDownload key={JSON.stringify([user?.id,projectId])} title={formData.title} plan={plan} chapters={formData.chapters} openStep={async step=>{ if (await selectComponent(step.section,step.component)) { if(titleTools.current) titleTools.current.open=false; changeEditorArea("write"); } }} reviewCopy={reviewCopy} setReviewCopy={setReviewCopy} projectType={projectData.type} busy={isDownloading} onDownload={(compact,map) => handleDownload('docx',compact,map)} onDownloadPdf={(compact,map) => handleDownload('pdf',compact,map)} onReviewCorrections={handleRepairDocument}
                disabled={planBusy || pendingChanges || isEditing}
                disabledReason={pendingChanges || pendingEvidence || isEditing ? 'Save your changes before downloading the whole manuscript.' : 'Finish the current operation before downloading.'} />
            </div>
          </details>
        </header>

        <ManuscriptCorrectionDialog open={correctionOpen} onOpenChange={setCorrectionOpen} project={{ ...formData, type: projectData.type }}
          onApply={chapters => { setFormData(previous => ({ ...previous, chapters })); setReviewed(false); toast.success('Corrections placed in your working draft. Review them, then save the project.'); }}
          onEdit={(section, component) => { setSelectedSection(section); setSelectedComponent(component); }} />
        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Changes need attention</AlertTitle>
            <AlertDescription><p>{error}</p><Button type="button" variant="outline" size="sm" className="mt-3 gap-2 bg-white text-foreground" onClick={handleWorkingCopyBackup}><Download size={16}/>Back up unsaved writing</Button><p className="mt-2 text-xs">Downloads a working-copy JSON file, including the text currently in the editor. It is not a submission document.</p></AlertDescription>
          </Alert>
        )}

        {isDownloading && (
          <OperationProgress
            title={`Preparing editable ${downloadFormat.toUpperCase()}`}
            stage={downloadStatus || 'Starting document preparation'}
            value={downloadProgress}
            steps={projectDownloadSteps}
          />
        )}

        {lastDownload && (
          <Alert>
            <DownloadIcon className="h-4 w-4" />
            <AlertTitle>Download ready</AlertTitle>
            <AlertDescription>
              If the file did not save automatically, click this link:
              {' '}
              <a href={lastDownload.url} download={lastDownload.fileName} className="font-medium text-primary underline">
                {lastDownload.fileName}
              </a>
              {lastDownload.warnings?.map(note=><p className="mt-2 font-medium" key={note}>{note}</p>)}
            </AlertDescription>
          </Alert>
        )}

        {documentArtifactCount > 0 && !isEditing && ['references', 'appendices'].includes(selectedSection) && (
          <Alert>
            <Wand className="h-4 w-4" />
            <AlertTitle>Document cleanup needed</AlertTitle>
            <AlertDescription>
              {documentArtifactCount} section{documentArtifactCount === 1 ? '' : 's'} contain{documentArtifactCount === 1 ? 's' : ''} raw markdown, diagram lines, or export artifacts.
              {documentArtifactSections.length ? ` Check ${documentArtifactSections.slice(0, 3).join('; ')}${documentArtifactSections.length > 3 ? ` and ${documentArtifactSections.length - 3} more` : ''}.` : ''}
              {' '}Use repair before downloading the final document.
            </AlertDescription>
            <div className="mt-3">
              <Button type="button" size="sm" className="gap-2" onClick={handleRepairDocument} disabled={isSaving}>
                {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand className="h-4 w-4" />}
                Clean document formatting
              </Button>
            </div>
          </Alert>
        )}

        {selectedSection === 'references' && !isEditing && (
          <Alert>
            <BookText className="h-4 w-4" />
            <AlertTitle>Reference tracker</AlertTitle>
            <AlertDescription>
              {citationKeys.length === 0 ? (
                'No APA-style citations detected yet. As students write citations like (WHO, 2021), they will appear here.'
              ) : missingReferenceKeys.length === 0 ? (
                `Detected ${citationKeys.length} citation${citationKeys.length === 1 ? '' : 's'} with readable matching reference entries. This does not verify source authenticity or support for each claim.`
              ) : (
                <>
                  Detected {citationKeys.length} citation{citationKeys.length === 1 ? '' : 's'}. Missing or incomplete reference entries for:{' '}
                  <span className="font-medium">{missingReferenceKeys.slice(0, 8).join(', ')}</span>
                  {missingReferenceKeys.length > 8 ? ` and ${missingReferenceKeys.length - 8} more` : ''}.
                </>
              )}
            </AlertDescription>
            {missingReferenceKeys.length > 0 && (
              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                <Button type="button" size="sm" className="gap-2" onClick={handleAddAllReferencePlaceholders}>
                  <BookText className="h-4 w-4" />
                  Add all missing reference placeholders
                </Button>
                <Button type="button" size="sm" variant="outline" className="gap-2 bg-white" onClick={() => selectComponent('references', 'content')}>
                  Open References
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            )}
          </Alert>
        )}

        {!shouldShowSupportPanel && showEvidenceTools && (
          <div className="flex flex-col gap-3 rounded-lg border bg-card p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold">Need sources for this section?</p>
              <p className="text-sm text-muted-foreground">
                Keep writing first, or open evidence search and source tools when you are ready to add citations.
              </p>
            </div>
            <Button variant="outline" className="gap-2 bg-white" onClick={() => setSupportPanelOpen(true)}>
              <Search className="h-4 w-4" />
              Open evidence tools
            </Button>
          </div>
        )}

        <div className={cn(
          "mx-auto w-full max-w-5xl space-y-4",
          !shouldShowSupportPanel && "hidden",
          selectedSection === 'chapter4' && projectData?.type !== 'report' && "hidden"
        )}>
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              {sourcesView ? 'Sources for this project' : selectedSection === 'references'
                ? 'APA tools appear here only while you are working on References.'
                : selectedSection === 'chapter4'
                  ? 'Tables, charts, and result helpers appear here only while you are working on Chapter 4.'
                  : 'Evidence tools appear here only while you are writing sections that need sources.'}
            </p>
          {selectedSection === 'references' && isEditing && <p role="status">Save or cancel your References edit in Write before changing sources.</p>}
          <fieldset disabled={isSaving || isGenerating || toolsBusy || appendixBusy || !!pendingDraft || (selectedSection === 'references' && isEditing)} className="min-w-0"><Accordion
            type="multiple"
            key={selectedSection}
            value={openEvidenceSections}
            onValueChange={setOpenEvidenceSections}
            className="space-y-3"
          >
          <AccordionItem value="evidence-search" className={cn("rounded-lg border bg-card px-4", !showEvidenceTools && "hidden")}>
            <AccordionTrigger>
              <span className="flex items-center gap-2">
                <Search className="h-4 w-4" />
                Find or add a source
              </span>
            </AccordionTrigger>
            <AccordionContent>
              <div className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
                <div className="space-y-3">
                  <div className="rounded-lg border bg-muted/20 p-3">
                    <p className="font-medium">Search strings</p>
                    <p className="text-xs text-muted-foreground">Copy one into Google Scholar, PubMed, or another source database.</p>
                    <div className="mt-3 space-y-2">
                      {evidenceSearchStrings.map((query) => (
                        <div key={query} className="flex items-center justify-between gap-2 rounded-md border bg-white p-2 text-sm">
                          <span className="line-clamp-2">{query}</span>
                          <Button size="sm" variant="outline" onClick={() => copySearchString(query)}>
                            <Copy className="mr-1 h-3 w-3" />
                            Copy
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-lg border bg-muted/20 p-3">
                    <p className="font-medium">Check sources before submission</p>
                    <p className="mt-2 text-sm">Open the roadmap in Write for a list of citations to check and links back to your text.</p>
                    <button type="button" className="min-h-11 text-sm font-medium text-primary underline"
                      onClick={() => { changeEditorArea('write'); setRoadmapVisible(true); }}>Open roadmap</button>
                  </div>
                </div>

                <div className="rounded-lg border bg-white/70 p-3 dark:bg-card/70">
                  <p className="font-medium">Source details</p>
                  <div className="mt-3 grid gap-2 md:grid-cols-2">
                    <WorkspaceInputField id="source-title" label="Source title" value={sourceDraft.title} onChange={(event) => setSourceDraft(prev => ({ ...prev, title: event.target.value }))} />
                    <WorkspaceInputField id="source-authors" label="Authors or organization" value={sourceDraft.authors} onChange={(event) => setSourceDraft(prev => ({ ...prev, authors: event.target.value }))} />
                    <WorkspaceInputField id="source-year" label="Publication year" inputMode="numeric" value={sourceDraft.year} onChange={(event) => setSourceDraft(prev => ({ ...prev, year: event.target.value.replace(/[^\d]/g, '').slice(0, 4) }))} />
                    <div className="grid gap-2"><Label htmlFor="source-type">Source type</Label>
                    <Select value={sourceDraft.sourceType} onValueChange={(value) => setSourceDraft(prev => ({ ...prev, sourceType: value }))}>
                      <SelectTrigger id="source-type" className="min-h-11 border-foreground/35"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {sourceTypeOptions.map((type) => <SelectItem key={type} value={type}>{type}</SelectItem>)}
                      </SelectContent>
                    </Select></div>
                    <WorkspaceInputField id="source-doi" label="DOI (optional)" value={sourceDraft.doi} onChange={(event) => setSourceDraft(prev => ({ ...prev, doi: event.target.value }))} />
                    <WorkspaceInputField id="source-url" label="Source URL (optional)" value={sourceDraft.url} onChange={(event) => setSourceDraft(prev => ({ ...prev, url: event.target.value }))} />
                    <div className="grid gap-2"><Label htmlFor="source-use">Use in this project</Label>
                    <Select value={sourceDraft.intendedUse} onValueChange={(value) => setSourceDraft(prev => ({ ...prev, intendedUse: value }))}>
                      <SelectTrigger id="source-use" className="min-h-11 border-foreground/35"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {sourceUseOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
                      </SelectContent>
                    </Select></div>
                    <WorkspaceInputField id="source-notes" label={sourceDraft.intendedUse==='literatureIntroduction' ? 'Finding for 2.0 (include the group and place studied)' : 'Key finding or note (optional)'} value={sourceDraft.notes} onChange={(event) => setSourceDraft(prev => ({ ...prev, notes: event.target.value }))} />
                    <div className="md:col-span-2"><WorkspaceTextField id="source-reference" label="APA reference (optional)" className="min-h-24" value={sourceDraft.apaReference} onChange={(event) => setSourceDraft(prev => ({ ...prev, apaReference: event.target.value }))} /></div>
                  </div>
                  <div className="mt-3 flex justify-end">
                    <Button onClick={handleSaveSource} className="gap-2">
                      <Library className="h-4 w-4" />
                      Save source
                    </Button>
                  </div>
                </div>
              </div>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="sources-library" className={cn("rounded-lg border bg-card px-4", !showEvidenceTools && "hidden")}>
            <AccordionTrigger>
              <span className="flex items-center gap-2">
                <Library className="h-4 w-4" />
                My Sources
              </span>
            </AccordionTrigger>
            <AccordionContent>
              {sourceItems.length === 0 ? (
                <div className="space-y-3"><p className="text-sm text-muted-foreground">No sources added to this project yet.</p><Button type="button" variant="outline" className="gap-2" onClick={() => { setOpenEvidenceSections(values => Array.from(new Set([...values, 'evidence-search']))); requestAnimationFrame(() => document.getElementById('source-title')?.focus()); }}><Plus size={16}/>Add a source</Button></div>
              ) : (
                <div className="grid gap-2 lg:grid-cols-2">
                  {sourceItems.map((source: any) => (
                    <div key={source.id} className="rounded-lg border bg-white/70 p-3 text-sm dark:bg-card/70">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-medium">{source.title}</p>
                          <p className="text-xs text-muted-foreground">{source.authors || 'Unknown author'} • {source.year || 'n.d.'} • {source.sourceType}</p>
                        </div>
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium">{sourceUseOptions.find((option) => option.value === source.intendedUse)?.label || 'Other'}</span>
                      </div>
                      {noteEdit && noteEdit.project===projectId && noteEdit.id===source.id ?
                        <div className="mt-3 space-y-2">
                          <label className="block">Source finding
                            <textarea rows={4} className="mt-1 w-full rounded border bg-background p-2" value={noteEdit.text} disabled={planBusy}
                              onChange={e=>setNoteEdit({...noteEdit,text:e.target.value})}/>
                          </label>
                          <p className="text-xs text-muted-foreground">Keep each figure with its measure, year and denominator. Saved citations and references stay unchanged.</p>
                          <div className="flex flex-wrap gap-2">
                            <Button size="sm" disabled={planBusy||pendingChanges||pendingEvidence||!noteEdit.text.trim()||noteEdit.text.trim()===noteEdit.original} onClick={async()=>{
                              if((source.notes||'')!==noteEdit.original){toast.error('This source changed. Reopen the note before editing.');return;}
                              const updated=sourceItems.map(item=>item.id===source.id?{...item,notes:noteEdit.text.trim()}:item);
                              if(await saveWriting(undefined,{...formData,chapters:{...formData.chapters,_sourcesLibrary:updated}})){
                                setNoteEdit(null);toast.success('Source note saved. Check any writing that uses this finding.');
                              }
                            }}>Save note</Button>
                            <Button size="sm" variant="outline" disabled={isSaving} onClick={()=>setNoteEdit(null)}>Cancel</Button>
                          </div>
                        </div> : source.notes && <p className="mt-2 whitespace-pre-line text-xs">{source.notes}</p>}
                      <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">{source.apaReference}</p>
                      <div className="mt-3 flex flex-wrap gap-1">
                        <Button size="sm" variant="outline" disabled={!citationAllowed} title={!selectedSection.startsWith('chapter') ? 'Open the writing section that needs this citation first' : 'Insert in the current writing section'} onClick={() => handleInsertSourceCitation(source)}>
                          <Quote className="mr-1 h-3 w-3" />
                          Cite
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => handleAddSourceToReferences(source)}>
                          <BookText className="mr-1 h-3 w-3" />
                          Add reference
                        </Button>
                        {source.url && (
                          <Button size="sm" variant="ghost" onClick={() => window.open(source.url, '_blank')}>
                            <LinkIcon className="mr-1 h-3 w-3" />
                            Open
                          </Button>
                        )}
                        <Button size="sm" variant="outline" disabled={planBusy||pendingChanges||pendingEvidence||!!(noteEdit&&noteEdit.project===projectId)} onClick={()=>setNoteEdit({project:projectId!,id:source.id,original:source.notes||'',text:source.notes||''})}>
                          <Pencil className="mr-1 h-3 w-3"/>Edit note
                        </Button>
                        <Button size="sm" variant="ghost" disabled={!!(noteEdit&&noteEdit.project===projectId)} onClick={() => handleDeleteSource(source.id)}>
                          <Trash2 className="mr-1 h-3 w-3" />
                          Delete
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="references-manager" className={cn("rounded-lg border bg-card px-4", !sourcesView && selectedSection !== 'references' && "hidden")}>
            <AccordionTrigger>
              <span className="flex items-center gap-2">
                <BookText className="h-4 w-4" />
                References manager
              </span>
            </AccordionTrigger>
            <AccordionContent>
              <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
                <div className="grid gap-3 lg:grid-cols-3">
                  <div className="rounded-lg border bg-muted/20 p-3">
                    <div className="mb-2 flex items-center gap-2 font-medium">
                      <Quote className="h-4 w-4 text-primary" />
                      Insert citation
                    </div>
                    <div className="space-y-2">
                      <Input
                        aria-label="Citation author or organisation"
                        value={citationDraft.author}
                        onChange={(event) => setCitationDraft(prev => ({ ...prev, author: event.target.value }))}
                        placeholder="WHO or Ministry of Health"
                      />
                      <Input
                        aria-label="Citation year"
                        value={citationDraft.year}
                        onChange={(event) => setCitationDraft(prev => ({ ...prev, year: event.target.value }))}
                        placeholder="2021 or n.d."
                      />
                      <p className="text-xs text-muted-foreground">{citationAllowed ? 'Add to ' + selectedSectionLabel : 'Open a writing section that uses citations to insert one.'}</p>
                      <Button disabled={!citationAllowed} onClick={handleInsertCitation} className="w-full gap-2">
                        <Quote className="h-4 w-4" />
                        Insert citation
                      </Button>
                    </div>
                  </div>

                  <SourceLookup key={projectId} onAdd={record => {
                    if (!appendReference(record.reference, 'crossref')) return false;
                    setCitationDraft({author:record.author, year:record.year});
                    return true;
                  }}/>

                  <div className="rounded-lg border bg-muted/20 p-3">
                    <div className="mb-2 flex items-center gap-2 font-medium">
                      <BookText className="h-4 w-4 text-primary" />
                      Add manual reference
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="manual-reference-entry">Manual APA reference</Label>
                      <Textarea
                        id="manual-reference-entry"
                        value={manualReference}
                        onChange={(event) => setManualReference(event.target.value)}
                        placeholder="Paste the full APA reference here"
                        className="min-h-[92px]"
                      />
                      <Button variant="outline" onClick={handleAddManualReference} className="w-full gap-2">
                        <Plus className="h-4 w-4" />
                        Add manual reference
                      </Button>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 rounded-lg border bg-white/70 p-3 text-sm dark:bg-card/70">
                  <div className="flex items-center gap-3">
                    <Label htmlFor="reference-research-year">Research year</Label>
                    <Input
                      id="reference-research-year"
                      type="number"
                      min={1900}
                      max={new Date().getFullYear() + 5}
                      value={researchYear}
                      className="w-28"
                      onChange={(event) => {
                        const year = Number(event.target.value);
                        if (year >= 1900 && year <= new Date().getFullYear() + 5) {
                          setFormData((previous) => ({ ...previous, chapters: { ...previous.chapters, _researchYear: year } }));
                        }
                      }}
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <span className="rounded-full bg-primary/10 px-2 py-1 font-medium text-primary">
                      {citationKeys.length} citations detected
                    </span>
                    <span className="rounded-full bg-amber-100 px-2 py-1 font-medium text-amber-800">
                      {missingReferenceKeys.length} missing references
                    </span>
                    <span className="rounded-full bg-destructive/10 px-2 py-1 font-medium text-destructive">
                      {oldReferenceEntries.length} older than 10 years
                    </span>
                  </div>
                  {missingReferenceKeys.length > 0 && (
                    <div className="space-y-2">
                      <Button size="sm" className="w-full gap-2" onClick={handleAddAllReferencePlaceholders}>
                        <BookText className="h-4 w-4" />
                        Add all missing placeholders
                      </Button>
                      {missingReferenceKeys.slice(0, 6).map((key) => (
                        <div key={key} className="flex items-center justify-between gap-2 rounded-md border p-2">
                          <span>{key}</span>
                          <Button size="sm" variant="outline" onClick={() => handleAddReferencePlaceholder(key)}>
                            Add placeholder
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                  {oldReferenceEntries.length > 0 && (
                    <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-900">
                      <p className="font-medium">Check older sources before submission.</p>
                      {oldReferenceEntries.slice(0, 3).map((item: any) => (
                        <div key={item.id} className="flex items-start justify-between gap-2 rounded-md bg-white/70 p-2">
                          <span className="line-clamp-2">{item.reference}</span>
                          {!String(item.id).startsWith('legacy-') && (
                            <Button size="sm" variant="outline" onClick={() => toggleReferenceAcceptedOld(item.id)}>
                              {item.acceptedOld ? 'Review recorded' : 'Record review'}
                            </Button>
                          )}
                        </div>
                      ))}
                      {oldReferenceEntries.length > 3 ? <p>And {oldReferenceEntries.length - 3} more older source(s).</p> : null}
                    </div>
                  )}
                  <div className="space-y-2">
                    <p className="font-medium">References ({referenceEntries.length})</p>
                    <p className="text-xs text-muted-foreground">Citation links use author and year, not proof of source support. Save section edits to refresh matches.</p>
                    {plan.missing.length>0 && <details className="rounded-md border p-2">
                      <summary className="cursor-pointer font-medium">Citations without a complete reference ({plan.missing.length})</summary>
                      {plan.missing.map(({citation,step})=><button type="button" key={citation.key}
                        className="block min-h-11 text-left text-primary underline [overflow-wrap:anywhere]" disabled={planBusy}
                        onClick={()=>void openCitationSection(step)}>{citation.author}, {citation.year} · {step.label}</button>)}
                    </details>}
                    {!!referenceEntries.length && <select aria-label="Filter references" className="min-h-11 w-full rounded-md border bg-background px-2"
                      value={referenceFilter} onChange={e=>setReferenceFilter(e.target.value)}>
                      <option value="all">All references ({mappedReferences.length})</option>
                      <option value="issues">Check details ({mappedReferences.filter(r=>r.warnings.length).length})</option>
                      <option value="unused">No citation detected ({mappedReferences.filter(r=>!r.uses.length).length})</option>
                    </select>}
                    {referenceEntries.length>0 && <Input aria-label="Search references" placeholder="Search author, title, year or DOI" value={referenceSearch} onChange={e=>setReferenceSearch(e.target.value)} />}
                    {referenceEntries.length>0 && !visibleReferences.length && <p>No matching references.</p>}
                    {referenceEntries.length === 0 ? (
                      <p className="text-muted-foreground">No references saved yet.</p>
                    ) : (
                      visibleReferences.map(({item,uses,warnings,ambiguous}) => (
                        <div key={item.id} className="rounded-md border p-2">
                          {editingReferenceId === item.id ? (
                            <div className="space-y-2">
                              <Textarea value={editingReferenceText} onChange={(event) => setEditingReferenceText(event.target.value)} />
                              <div className="flex flex-wrap gap-2">
                                <Button size="sm" onClick={handleSaveReferenceEdit}>Save reference</Button>
                                <Button size="sm" variant="outline" onClick={() => setEditingReferenceId(null)}>Cancel</Button>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-2">
                              <p className="[overflow-wrap:anywhere]">{item.reference}</p>
                              {warnings.map(w=><p key={w} className="font-medium text-amber-800 dark:text-amber-300">{w}</p>)}
                              {uses.length ? <details>
                                <summary className="cursor-pointer font-medium">{ambiguous?'Possible citation locations':'Cited sections'} ({uses.length})</summary>
                                {uses.map(step=><button type="button" key={step.section+'.'+step.component} disabled={planBusy}
                                  className="block min-h-11 text-left text-primary underline" onClick={()=>void openCitationSection(step)}>{step.label}</button>)}
                              </details> : <p className="text-muted-foreground">No citation detected</p>}
                              <CheckSavedDoi key={item.reference} reference={item.reference}/>
                              {String(item.id).startsWith('legacy-') && <p className="text-xs text-muted-foreground">Edit pasted text directly in the References section.</p>}
                              <div className="flex flex-wrap gap-1">
                                <Button size="sm" variant="outline" disabled={!citationAllowed || ambiguous || /\[\[/.test(item.reference)} onClick={() => handleInsertCitationFromReference(item)}>
                                  <Quote className="mr-1 h-3 w-3" />
                                  Cite
                                </Button>
                                <Button size="sm" variant="outline" disabled={String(item.id).startsWith('legacy-')} onClick={() => handleStartEditReference(item)}>
                                  <Pencil className="mr-1 h-3 w-3" />
                                  Edit
                                </Button>
                                <Button size="sm" variant="ghost" onClick={() => toggleReferenceAcceptedOld(item.id)} disabled={String(item.id).startsWith('legacy-')}>
                                  {item.acceptedOld ? 'Clear review' : 'Record review'}
                                </Button>
                                <Button size="sm" variant="ghost" disabled={String(item.id).startsWith('legacy-')} onClick={() => handleDeleteReference(item.id)}>
                                  <Trash2 className="mr-1 h-3 w-3" />
                                  Delete
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="results-helper" className={cn("rounded-lg border bg-card px-4", selectedSection !== 'chapter4' && "hidden")}>
            <AccordionTrigger>
              <span className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4" />
                Enter category counts manually
              </span>
            </AccordionTrigger>
            <AccordionContent>
              <p className="mb-3 text-sm">Single response per participant. Enter category counts only, without a total row. Save the project to include results in Word and PDF.</p>
              {resultDraft.objectiveKey.startsWith('objective') && <p className="mb-3 text-sm font-medium">{objectiveTexts[Number(resultDraft.objectiveKey.slice(-1))-1] || 'Add the matching specific objective in Chapter One.'}</p>}
              <div className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
                <div className="space-y-3">
                  <div className="grid gap-2 lg:grid-cols-[1fr_190px_190px]">
                    <Input
                      value={resultDraft.title}
                      onChange={(event) => setResultDraft(prev => ({ ...prev, title: event.target.value }))}
                      placeholder="Result title e.g. Respondents' knowledge about malaria prevention"
                    />
                    <Select value={resultDraft.objectiveKey} onValueChange={(value) => setResultDraft(prev => ({ ...prev, objectiveKey: value }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {chapter4ObjectiveOptions.map((option) => (
                          <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select value={resultDraft.chartType} onValueChange={(value) => setResultDraft(prev => ({ ...prev, chartType: value }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="table">Table only</SelectItem>
                        <SelectItem value="bar">Bar graph</SelectItem>
                        <SelectItem value="pie">Pie chart</SelectItem>
                        <SelectItem value="table-bar">Table + bar graph</SelectItem>
                        <SelectItem value="table-pie">Table + pie chart</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="rounded-lg border bg-muted/20 p-3">
                    <div className="mb-3 rounded-md border bg-white p-2">
                      <p className="text-xs font-medium text-muted-foreground">Paste from Excel/CSV</p>
                      <div className="mt-2 grid gap-2 lg:grid-cols-[1fr_auto]">
                        <Textarea
                          value={resultPaste}
                          onChange={(event) => setResultPaste(event.target.value)}
                          placeholder={'Yes, 24\nNo, 6'}
                          className="min-h-[70px]"
                        />
                        <Button variant="outline" onClick={handleApplyResultPaste}>Apply rows</Button>
                      </div>
                    </div>
                    <div className="mb-2 hidden grid-cols-[minmax(0,1fr)_120px_90px_44px] gap-2 text-xs font-medium text-muted-foreground sm:grid">
                      <span>Category</span>
                      <span>Frequency</span>
                      <span>%</span>
                      <span />
                    </div>
                    <div className="space-y-2">
                      {resultDraft.rows.map((row, index) => {
                        const calculated = resultRows.find((item) => item.label === row.label.trim());
                        return (
                          <div key={index} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_44px] items-end gap-2 border-b pb-2 sm:grid-cols-[minmax(0,1fr)_120px_90px_44px] sm:border-0 sm:pb-0">
                            <label className="col-span-full min-w-0 text-xs sm:col-auto">
                              <span className="sm:sr-only">Category</span>
                              <Input className="min-h-11" value={row.label} onChange={(event) => updateResultRow(index, 'label', event.target.value)} placeholder="Yes" />
                            </label>
                            <label className="min-w-0 text-xs">
                              <span className="sm:sr-only">Frequency</span>
                              <Input className="min-h-11" inputMode="decimal" value={row.frequency} onChange={(event) => updateResultRow(index, 'frequency', event.target.value.replace(/[^\d.]/g, ''))} placeholder="24" />
                            </label>
                            <div className="flex min-h-11 items-center rounded-md border bg-card px-2 text-sm">
                              {calculated ? `${calculated.percentage}%` : '-'}
                            </div>
                            <Button size="icon" variant="ghost" className="h-11 w-11" aria-label={`Remove category ${index + 1}`} onClick={() => removeResultRow(index)} disabled={resultDraft.rows.length <= 2}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm text-muted-foreground">Total respondents: <strong>{resultTotal}</strong></span>
                      <div className="flex flex-wrap gap-2">
                        <Button variant="outline" size="sm" onClick={addResultRow}>
                          <Plus className="mr-1 h-3 w-3" />
                          Add row
                        </Button>
                        <Button size="sm" onClick={handleAddResultItem}>
                          Add result to Chapter 4
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border bg-white/70 p-3 dark:bg-card/70">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-medium">Preview</p>
                      <p className="text-xs text-muted-foreground">{resultRows.length ? getResultInterpretation(resultRows, resultDraft.title || 'this result') : 'Enter rows to preview charts.'}</p>
                    </div>
                    {resultDraft.chartType.includes('pie') ? <PieChartIcon className="h-5 w-5 text-primary" /> : <BarChart3 className="h-5 w-5 text-primary" />}
                  </div>
                  <div className="h-64 rounded-md border bg-white p-2">
                    {resultRows.length === 0 ? (
                      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">No chart data yet</div>
                    ) : resultDraft.chartType==='table' ? (
                      <div className="h-full overflow-auto"><table className="w-full text-left text-sm"><thead><tr><th>Category</th><th>Count</th><th>%</th></tr></thead><tbody>{resultRows.map(r=><tr key={r.label} className="border-b"><td className="break-all py-2">{r.label}</td><td>{r.frequency}</td><td>{r.percentage}%</td></tr>)}</tbody><tfoot><tr><th>Total</th><td>{resultTotal}</td><td>100%</td></tr></tfoot></table></div>
                    ) : resultDraft.chartType.includes('pie') ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={resultRows} dataKey="frequency" nameKey="label" outerRadius="78%">
                            {resultRows.map((_, index) => <Cell key={index} fill={chartColors[index % chartColors.length]} />)}
                          </Pie>
                          <RechartsTooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={resultRows}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="label" />
                          <YAxis allowDecimals={false} />
                          <RechartsTooltip />
                          <Bar dataKey="frequency" fill="#2563eb" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                  {resultDraft.chartType.includes('pie') && <ul className="flex flex-wrap gap-3 text-sm">
                    {resultRows.map((row,i)=><li className="break-all" key={row.label}><span aria-hidden className="mr-2 inline-block h-3 w-3 rounded-sm" style={{backgroundColor:chartColors[i%chartColors.length]}}/>{row.label}: {row.frequency} ({row.percentage}%)</li>)}
                  </ul>}
                </div>
              </div>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="table-figure-manager" className={cn("rounded-lg border bg-card px-4", selectedSection !== 'chapter4' && "hidden")}>
            <AccordionTrigger>
              <span className="flex items-center gap-2">
                <TableProperties className="h-4 w-4" />
                Tables, figures and pictures
              </span>
            </AccordionTrigger>
            <AccordionContent>
              <div className="space-y-4">
                <div className="rounded-lg border bg-muted/20 p-3">
                  <p className="mb-3 text-sm text-muted-foreground">
                    Register Chapter 4 tables, figures, and result pictures here first. The list page and DOCX captions will use the same numbers.
                  </p>
                <div className="grid gap-2 lg:grid-cols-[130px_190px_1fr]">
                  <Select value={assetDraft.type} onValueChange={(value) => setAssetDraft(prev => ({ ...prev, type: value }))}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Table">Table</SelectItem>
                      <SelectItem value="Figure">Figure</SelectItem>
                      <SelectItem value="Picture">Picture</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={assetDraft.objectiveKey} onValueChange={(value) => setAssetDraft(prev => ({ ...prev, objectiveKey: value }))}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {chapter4ObjectiveOptions.map((option) => (
                        <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    value={assetDraft.title}
                    onChange={(event) => setAssetDraft(prev => ({ ...prev, title: event.target.value }))}
                    placeholder="Title e.g. Demographic characteristics of respondents"
                  />
                </div>
                <div className="mt-2 grid gap-2 lg:grid-cols-[1fr_220px_auto]">
                  <Input
                    value={assetDraft.note}
                    onChange={(event) => setAssetDraft(prev => ({ ...prev, note: event.target.value }))}
                    placeholder="Short interpretation note, optional"
                  />
                  <Input
                    value={assetDraft.imageName}
                    onChange={(event) => setAssetDraft(prev => ({ ...prev, imageName: event.target.value }))}
                    placeholder="Image/result file name, optional"
                  />
                  <Button onClick={handleAddTableFigure} className="gap-2">
                    <Plus className="h-4 w-4" />
                    Add item
                  </Button>
                </div>
                </div>
                {tableFigureItems.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No Chapter 4 tables or figures registered yet.</p>
                ) : (
                  <div className="space-y-2">
                    {tableFigureItems.map((item: any) => (
                      <div key={item.id} className="rounded-md border bg-white/70 p-3 text-sm dark:bg-card/70">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p><strong>{item.number}:</strong> {item.title}</p>
                            <p className="text-xs text-muted-foreground">
                              {chapter4ObjectiveOptions.find((option) => option.value === item.objectiveKey)?.label || 'Chapter 4'}
                              {item.imageName ? ` • Placeholder: ${item.imageName}` : ''}
                            </p>
                            {item.note && <p className="mt-1 text-xs">{item.note}</p>}
                          </div>
                          <div className="flex shrink-0 gap-1">
                            {item.managedBy===managed ? <span className="text-xs text-muted-foreground">Reviewed batch</span> : <>
                            {!item.rows?.length && <Button size="sm" variant="outline" onClick={() => handleInsertAssetCaption(item)}>
                              Insert caption
                            </Button>}
                            <Button size="icon" variant="ghost" onClick={() => handleRemoveTableFigure(item.id)} title="Remove">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                            </>}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </AccordionContent>
          </AccordionItem>
          </Accordion></fieldset>
          </div>
        </div>

        <div ref={writingShellRef} className={cn("project-writing-shell writing-controls mx-auto w-full space-y-3", sourcesView && "hidden")}>
          <div ref={sectionBarRef} className="chapter-bar sticky z-30" style={{ top: 'var(--workspace-header-height, 4rem)' }}>
            <BookText className="chapter-book" size={23} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="chapter-name" title={chapterLabel}>
                {chapterName}{chapterTopic.length > 0 && <span className="hidden sm:inline">:{chapterTopic.join(':')}</span>}
              </p>
              <div className="chapter-position">
                <span>Step {currentStepIndex + 1} of {workflowSteps.length}</span>
                <span className="chapter-track" aria-hidden="true"><span style={{width: ((currentStepIndex + 1) / Math.max(workflowSteps.length, 1)) * 100 + '%'}} /></span>
                <span className="hidden truncate md:block">{plan.drafted + plan.reviewed} filled · {plan.reviewed} reviewed</span>
              </div>
            </div>
            <Button ref={roadmapTriggerRef} variant="outline" aria-haspopup="dialog" aria-expanded={roadmapVisible} className="chapter-roadmap" disabled={isSaving || isGenerating}
              onClick={() => { setRoadmapSection(selectedSection); setRoadmapOpen(true); setRoadmapVisible(true); }}>
              <ListChecks className="h-4 w-4" aria-hidden="true" />Roadmap
            </Button>
            <Button type="button" className="chapter-export" aria-label="Export PDF or Word" title="Export PDF or Word" onClick={focusManuscriptDownloads}>
              <Download size={16} aria-hidden="true" /><span className="hidden sm:inline">Export</span>
            </Button>
          </div>
          <Sheet open={roadmapVisible} onOpenChange={open=>{setRoadmapVisible(open); if(!open)setSectionSearch('');}}>
            <SheetContent className="writing-controls flex h-[100dvh] w-full flex-col gap-3 bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-md sm:p-6" onCloseAutoFocus={event => {
              event.preventDefault();
              if (focusFilesAfterClose.current) {
                focusFilesAfterClose.current = false;
                requestAnimationFrame(focusManuscriptDownloads);
                return;
              }
              if (focusTitleAfterClose.current) {
                focusTitleAfterClose.current = false;
                requestAnimationFrame(focusTitle);
                return;
              }
              const selected = roadmapSelectionPending.current;
              roadmapSelectionPending.current = false;
              requestAnimationFrame(() => {
                const target = selected ? editorPanelRef.current?.querySelector<HTMLElement>('[data-section-heading]') : roadmapTriggerRef.current;
                target?.focus();
              });
            }}>
              <SheetHeader className="shrink-0 pr-6 text-left">
                <SheetTitle>Research roadmap</SheetTitle>
                <SheetDescription>{pendingChanges ? 'Save your edits to update the checks.' : `${plan.drafted + plan.reviewed} filled · ${plan.reviewed} reviewed`}</SheetDescription>
              </SheetHeader>
              <input type="search" aria-label="Find a research section" placeholder="Find a section, e.g. sample size"
                className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-base focus-visible:ring-2 focus-visible:ring-ring"
                value={sectionSearch} onChange={e=>setSectionSearch(e.target.value)}/>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1">
                {searchWords.length ? <>
                  <p role="status" className="py-2 text-sm text-muted-foreground">{matchingSteps.length ? matchingSteps.length+' matching sections' : 'No matching section. Try a shorter phrase.'}</p>
                  {matchingSteps.map(step=><button key={step.section+'.'+step.component} type="button" disabled={planBusy}
                    aria-current={selectedSection === step.section && selectedComponent === step.component ? 'step' : undefined}
                    className="block min-h-12 w-full border-b px-2 py-3 text-left text-sm hover:bg-muted aria-[current=step]:bg-primary/10 aria-[current=step]:text-primary"
                    onClick={()=>void selectComponent(step.section,step.component).then(ok=>{if(ok)setSectionSearch('');})}>
                    <span className="block font-medium">{step.label}</span>
                    <span className="text-xs text-muted-foreground">{step.sectionLabel} · {getComponentStatus(step.section,step.component)}</span>
                  </button>)}
                </> : <>
                <h3 className="mb-2 font-semibold">{plan.next ? 'Your next step' : 'Writing progress'}</h3>
                <NextTask plan={plan} open={openPlanStep} disabled={planBusy} current={selectedSection + '.' + selectedComponent}/>
                <nav aria-label="Manuscript sections" className="mt-4">
                  {getWorkflowOrder(projectData?.type || 'proposal')
                    .filter(section => structure[section as keyof typeof structure])
                    .map(section => renderSectionCard(section, getComponentsForSection(structure[section as keyof typeof structure])))}
                </nav>
                <h3 className="mb-2 mt-5 font-semibold">Draft review</h3>
                {!pendingChanges && !pendingEvidence && !isEditing &&
                  <ResearchCompanion chapters={formData.chapters} plan={plan} report={projectData.type==='report'} open={openPlanStep} disabled={planBusy}/>}
                <div className="mt-3">
                  <ResearchReview key={projectId} proposal={linkedProposal(projectData,projects)} project={{type:projectData.type, title:formData.title, chapters:formData.chapters}}
                    plan={plan} disabled={planBusy} pending={pendingChanges || pendingEvidence || isEditing} open={openPlanStep}
                    revision={revisionKey(projectData)}
                    files={()=>{focusFilesAfterClose.current=true; setRoadmapVisible(false);}}
                    defence={()=>navigate('/defence-slides?'+new URLSearchParams({[projectData.type==='report'?'report':'project']:projectData.id}))}
                    editTitle={() => { focusTitleAfterClose.current = true; setRoadmapVisible(false); }}/>
                </div>
                </>}
              </div>
            </SheetContent>
          </Sheet>

          {/* Main Content Area */}
          <div className="study-tools-panel flex min-w-0 flex-wrap items-center gap-x-5 border-b [&>details]:my-0 [&>details]:border-none [&>details[open]]:w-full [&_summary]:min-h-11 [&_summary]:py-3">
            {projectData?.type==='proposal' && !privateDraftFlow && <ProposalNotes key={projectId} title={formData.title} plan={plan} published={formData.chapters._publishedData===true}
              refs={formData.chapters.references?.content||''} sources={formData.chapters._sourcesLibrary}
              disabled={planBusy||isEditing} busy={setToolsBusy} apply={(section,items,papers)=>{
                setFormData(prev=>{
                  let next=papers.length?{...prev,chapters:{...prev.chapters,_sourcesLibrary:addStudies(prev.chapters._sourcesLibrary||[],papers)}}:prev;
                  for(const {id,html} of items){
                    if(getComponentContent(next.chapters,section,id)?.trim())continue;
                    next={...next,...mergeActiveWriting(next,'proposal',section,id,html,false,{section:selectedSection,component:selectedComponent})};
                  }
                  return next;
                });
                setReviewed(false);
                toast.success('Draft inserted. Save the project before leaving.');
              }}/>}
            {!toolsLoaded ? <button type="button" className="min-h-11 text-sm font-medium text-primary"
              onClick={()=>{setToolsLoaded(true);setToolsOpen(true);}}>Study tools</button> :
            <React.Suspense fallback={<p role="status" className="py-3 text-sm">Loading study tools...</p>}>
            <ResearchProjectTools form={isEditing?{...formData,chapters:{...formData.chapters,[selectedSection]:{...formData.chapters[selectedSection],[selectedComponent]:temporaryContent}}}:formData} type={projectData?.type || 'proposal'} disabled={isSaving || isGenerating || readingSupport || !!pendingDraft} onBusy={setToolsBusy} onOpenChange={setToolsOpen}
            expanded={toolsOpen}
            saveAction={toolsOpen && (pendingChanges || pendingEvidence || isSaving ?
              <Button disabled={isSaving || isGenerating || toolsBusy || readingSupport || appendixBusy || !!pendingDraft} onClick={handleSave}>
                <Save size={16} className="mr-2"/>{isSaving ? 'Saving...' : 'Save project'}
              </Button> : <span role="status" className="text-sm text-muted-foreground">{projectSaveLabel(user?.id || '', isSupabaseConfigured)}</span>)}
            onChange={next => { setFormData(next); if(isEditing)setTemporaryContent(getComponentContent(next.chapters,selectedSection,selectedComponent)); setReviewed(false); setGenerationError(null); }}
            onNavigate={(section,id) => { const available = writingSections(projectData?.type || 'proposal',section); const target = available.find(([key])=>key===id || (legacySectionAliases[id]||[]).includes(String(key)) || (section==='chapter4'&&id==='results'&&key==='objectiveFindings')); if(target) {void selectComponent(section,String(target[0])); editorPanelRef.current?.scrollIntoView({behavior:'smooth',block:'start'});} else toast.info('Open this page from the research roadmap to check its current version.'); }} />
            </React.Suspense>}
            {!privateDraftFlow&&projectData&&<ManuscriptPages key={projectId} chapters={formData.chapters} proposal={projectData.type==='proposal'}
              correctCount={()=>{
                const html=instrumentCountPreview(formData.chapters);
                if(!html)return;
                setFormData(prev=>prev.chapters!==formData.chapters?prev:
                  mergeActiveWriting(prev,projectData.type==='report'?'report':'proposal','chapter3','researchInstruments',html,false,{section:selectedSection,component:selectedComponent}));
                setReviewed(false);
                toast.success('Instrument description updated. Save the project before leaving.');
              }}
              disabled={planBusy||isEditing} insert={({section,id,html})=>{
                setFormData(prev=>getComponentContent(prev.chapters,section,id)?.trim()?prev:
                  mergeActiveWriting(prev,projectData.type==='report'?'report':'proposal',section,id,html,false,{section:selectedSection,component:selectedComponent}));
                setReviewed(false);
                toast.success('Draft inserted. Save the project before leaving.');
              }}/>}
            {!privateDraftFlow && <AcademicProfile study={study} />}
          </div>
          <div ref={editorPanelRef} className="project-editor-scroll-target min-w-0">
            {isEditing && !reviewed && !planBusy && !recovery.pending && draftKey &&
              savedSnapshot.current===formSnapshot &&
              <div className="mb-3 flex flex-wrap items-center gap-x-3 text-sm [.project-writing-shell:has([data-writing-focus=true])_&]:hidden">
                <Button type="button" variant="outline" disabled={recovery.status!=='Section backed up in this tab'} onClick={()=>{
                  try {
                    const copy=getCopy(sessionStorage,draftKey);
                    if(!copy || copy.revision!==revision || copy.html!==temporaryContent) {
                      toast.info('Wait for the latest backup or save the project first.');
                      return;
                    }
                    leavingWithCopy.current=true;
                    navigate('/dashboard');
                  } catch { toast.error('Cannot confirm a backup. Save the project first.'); }
                  finally { leavingWithCopy.current=false; }
                }}>Pause and return to dashboard</Button>
                <span>Text only, for up to 12 hours in this tab. Save the project before closing.</span>
              </div>}
            {recovery.pending && <section aria-label="Unsaved section" className="mb-3 space-y-2 rounded-lg border border-teal-600 bg-card p-3 text-sm [overflow-wrap:anywhere]">
              <strong>Unsaved copy of {selectedComponentMeta?.label}</strong>
              <p>From this tab · {new Date(recovery.pending.time).toLocaleString()}. Only section text is backed up.</p>
              <details><summary className="min-h-11 cursor-pointer py-3 font-medium">Preview recovered text</summary>
                <div className="max-h-52 overflow-auto whitespace-pre-wrap select-text">{stripHtmlWithBreaks(recovery.pending.html)||'Empty section'}</div>
              </details>
              {recovery.pending.revision!==revision && <p>The saved project has changed. Copy any wording you need from the preview. Automatic restoration is disabled.</p>}
              {isEditing && <p>Save or cancel your current edits before restoring. A new backup will wait until you resolve this copy.</p>}
              <div className="flex flex-wrap gap-2">
                {recovery.pending.revision===revision && <Button type="button" disabled={planBusy||isEditing} onClick={()=>{
                  if(!recovery.pending)return;
                  const restored=sanitizeChapterHtml(recovery.pending.html);
                  setTemporaryContent(restored);setReviewed(false);setIsEditing(true);recovery.accept();
                }}>Restore for editing</Button>}
                <Button type="button" variant="outline" disabled={planBusy} onClick={()=>{if(window.confirm('Discard this tab copy? Your project will stay unchanged.'))recovery.discard()}}>Discard tab copy</Button>
              </div>
            </section>}
            {planned.length>0 && <details className="mb-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
              <summary className="cursor-pointer font-semibold">Review planned wording ({planned.length})</summary>
              <p className="mt-2">Compare these statements with your study records. Report completed steps in the past tense, explain changes and leave future actions as plans.</p>
              <ul className="ml-5 list-disc space-y-2 pt-2">{planned.map((sentence,i)=><li key={i}>{sentence}</li>)}</ul>
            </details>}
            <section aria-label="Current section" className="min-w-0">
              <div className="relative min-h-[400px]">
                {!privateDraftFlow&&citationRule(selectedSection,selectedComponent)==='evidence'&&
                  <StudyFinder key={JSON.stringify([projectId,selectedSection,selectedComponent,formData.title])} title={formData.title} html={isEditing?temporaryContent:selectedContent} saved={sourceItems} disabled={planBusy}
                    apply={(s,html)=>{
                      syncSourceItems(addStudies(sourceItems,[s]));
                      if(html!==undefined){setTemporaryContent(sanitizeChapterHtml(html));setIsEditing(true);setReviewed(false);}
                    }}/>}
                {privateDraftFlow && writingWorkspace && !fixedSection && <div className="mb-4 space-y-2 border-l-2 border-primary pl-3 text-sm">
                  <p className="font-medium">Protected AI draft · student-test proposal only</p>
                  <label className="flex items-start gap-2"><input type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={privateDraftConsent} onChange={event => setPrivateDraftConsent(event.target.checked)} disabled={isGenerating} />
                    <span>I approve sending the saved synthetic topic, selected section, study decisions and source notes to DeepSeek or Gemini when I request a draft. No real participant information is included. Drafts need review and are not saved automatically.</span></label>
                  <p className="text-muted-foreground">Keys stay on the server. Reopening an existing request recovers its status without another paid generation.</p>
                </div>}
                {!isEditing && formData.chapters._writingUndo?.[`${selectedSection}.${selectedComponent}`] &&
                  <Button variant="outline" size="sm" className="mb-3" disabled={planBusy || !!pendingDraft} onClick={()=>{
                    setTemporaryContent(formData.chapters._writingUndo[`${selectedSection}.${selectedComponent}`]);
                    setIsEditing(true);
                    setReviewed(false);
                    toast.info('Earlier wording opened in the editor. Save to restore it, or cancel to keep the current version.');
                  }}>Preview previous version</Button>}
                {pendingDraft && <DraftComparison open studies={pendingDraft.cited} notices={pendingDraft.notices} title="Compare section drafts" current={pendingDraft.current} proposed={pendingDraft.proposed} onDismiss={()=>setPendingDraft(null)} onAccept={()=>{
                  if(pendingDraft.project!==projectId || pendingDraft.section!==selectedSection || pendingDraft.component!==selectedComponent || (isEditing?temporaryContent:selectedContent)!==pendingDraft.current || JSON.stringify(latestWritingForm.current)!==pendingDraft.fingerprint){setPendingDraft(null);toast.error('The section or study details changed. Generate another draft to compare with your latest text.');return;}
                  const proposal=pendingDraft;
                  setFormData((prev:typeof formData)=>{const next=proposal.workspace?updateProjectStudyWorkspace(prev,proposal.workspace):prev;return {...next,chapters:{...next.chapters,...(proposal.cited?.length?{_sourcesLibrary:addStudies(next.chapters._sourcesLibrary||[],proposal.cited)}:{}),_writingUndo:{...next.chapters._writingUndo,[`${selectedSection}.${selectedComponent}`]:proposal.current}}};});
                  setTemporaryContent(proposal.proposed);setDraftNotices(proposal.notices);setReviewed(false);setIsEditing(true);setPendingDraft(null);
                }} />}
                {generationError && <Alert variant="destructive" className="my-3"><AlertTitle>{generationError.title}</AlertTitle><AlertDescription>{generationError.message}{isWritingPageUpdateError(new Error(generationError.detail)) && <div className="mt-3 flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={handleWorkingCopyBackup}>Back up unsaved writing</Button><Button variant="outline" size="sm" disabled={pendingChanges || pendingEvidence || isSaving || isGenerating || toolsBusy || appendixBusy || !!pendingDraft} onClick={() => window.location.reload()}>Reload saved page</Button></div>}{generationError.title === 'Check your research key' && <Button variant="outline" size="sm" onClick={() => navigate('/settings#ai')} className="ml-2">Open Settings</Button>}{generationError.retryable && <Button variant="outline" size="sm" disabled={isGenerating || isSaving || !!currentNeeds.length} onClick={() => handleImproveWithAI(generationError.action)} className="ml-2">Retry generation</Button>}</AlertDescription></Alert>}
                {isGenerating ? (
                  <div role="status" className="flex flex-col items-center justify-center gap-4 py-16">
                    <Loader2 className="h-8 w-8 animate-spin" />
                    <p className="text-sm">{citationRule(selectedSection,selectedComponent)==='evidence'?'Finding studies and preparing your draft.':'Preparing this section.'} Your previous text is kept.</p>
                    <Button variant="outline" onClick={() => { generationRequest.current++; setIsGenerating(false); }}>Stop waiting</Button>
                  </div>
                ) : (<>
                  {runtimeConfig.projectAppendixUploads&&selectedSection==='appendices'&&user?.id&&projectData?.userId===user.id&&<AppendixAttachments key={`${projectId}:${selectedComponent}`} context={{ownerId:user.id,projectId:projectId!}} appendixKey={selectedComponent} images={formData.chapters._appendixAttachments} disabled={isSaving||isGenerating||isDownloading} onBusy={setAppendixBusy} onChange={images=>setFormData(previous=>({...previous,chapters:{...previous.chapters,_appendixAttachments:images}}))}/>}
                  <ProjectEditorContent
                    toolsOpen={toolsOpen}
                    isEditing={isEditing}
                    startEditing={handleStartEditing}
                    cancelEditing={handleCancelEditing}
                    saveContent={() => {
                      handleSaveContent();
                      addToRecent(
                        selectedSection,
                        selectedComponent,
                        sectionComponents.find(c => c.id === selectedComponent)?.label || ''
                      );
                    }}
                    onSaveProject={handleSave}
                    canSaveProject={pendingChanges || pendingEvidence}
                    saving={isSaving}
                    saveStatus={isSaving ? 'Saving...' : isEditing && recovery.status ? recovery.status+' · Unsaved changes' : pendingChanges || pendingEvidence ? 'Unsaved changes' : projectSaveLabel(user?.id || '', isSupabaseConfigured)}
                    temporaryContent={temporaryContent}
                    setTemporaryContent={value => { if (value !== temporaryContent) { setTemporaryContent(value); setReviewed(false); } }}
                    busy={isSaving || readingSupport || toolsBusy || appendixBusy || !!pendingDraft}
                    generationBlocked={!!currentNeeds.length}
                    generationRequirements={currentNeeds}
                    onResolveRequirements={() => { setPreparationExpanded(true); setShowPreparationErrors(true); }}
                    fixedSection={fixedSection}
                    reviewed={reviewed}
                    checkPrompt={guide.check}
                    lengthHint={guide.regionalHint || undefined}
                    referenceText={formData.chapters.references?.content || ''}
                    onReferences={() => { changeEditorArea('sources'); setOpenEvidenceSections(['references-manager']); window.scrollTo({ top: 0 }); }}
                    evidenceExpected={guide.citationPolicy === 'evidence'}
                    onReview={setReviewed}
                    nextLabel={upcoming && upcoming.section !== selectedSection && upcoming.label !== upcoming.sectionLabel
                      ? upcoming.sectionLabel + ' · ' + upcoming.label : upcoming?.label}
                    sectionKey={selectedSection + '.' + selectedComponent}
                    preparation={writingWorkspace && (!fixedSection || selectedComponent === 'researchQuestions' || currentNeeds.length > 0) ? (
                      <div className="space-y-4">
                      {(currentNeeds.length > 0 || ['studyDesign', 'sampleSize', 'samplingMethod', 'specificObjectives', 'researchQuestions'].includes(selectedComponent)) && <Accordion key={`${selectedSection}-${selectedComponent}`} type="single" collapsible value={preparationExpanded ? 'prepare' : ''} onValueChange={value => setPreparationExpanded(value === 'prepare')}>
                        <AccordionItem value="prepare" className="border-y">
                          <AccordionTrigger className="min-h-12 text-left">{['specificObjectives', 'researchQuestions'].includes(selectedComponent) ? 'Number of objectives' : 'Study details for this section'}{currentNeeds.length ? ` · ${currentNeeds.length} needed` : ''}</AccordionTrigger>
                          <AccordionContent className="space-y-4">
                            {!['specificObjectives', 'researchQuestions'].includes(selectedComponent) && <p className="text-xs text-muted-foreground"><span className="font-semibold text-red-600 dark:text-red-400">*</span> Required for draft generation</p>}
                            <ChapterStudyDetails embedded showErrors={showPreparationErrors} workspace={writingWorkspace} sectionId={selectedComponent} disabled={isSaving || isGenerating} onChange={updateStudyWorkspace} />
                          </AccordionContent>
                        </AccordionItem>
                      </Accordion>}
                      {draftNotices.length > 0 && <div role="status" className="border-l-2 border-amber-500 pl-3 text-sm text-muted-foreground">{draftNotices.map(notice => <p key={notice} className="mb-2">{notice}</p>)}</div>}
                      </div>
                    ) : undefined}
                    improveWithAI={isCurrentComponentAutoFilled ? () => toast.info('This page is prefilled from your profile and the DOCX template.') : handleImproveWithAI}
                    label={selectedComponentMeta?.label || ''}
                    description={currentStep?.deferred
                      ? 'You can return after ' + getDeferredPageMilestone(selectedComponent) + '. ' + guide.purpose
                      : isCurrentComponentAutoFilled ? 'Prefilled from your project and profile. ' + guide.purpose : guide.purpose}
                    currentValue={selectedContent}
                    allowAI={!isCurrentComponentAutoFilled && selectedSection !== 'references'}
                    aiActions={
                      selectedSection === 'references'
                        ? []
                        : selectedSection === 'chapter1' && selectedComponent === 'introduction'
                          ? [
                              { id: 'draft', label: 'Generate intro only' },
                              { id: 'improve', label: 'Improve' },
                              { id: 'academic', label: 'Make academic' },
                              { id: 'shorten', label: 'Shorten' },
                              { id: 'uhpab', label: 'Check UHPAB' }
                            ]
                        : selectedSection === 'chapter4'
                          ? [
                              { id: 'draft', label: 'Draft starter' },
                              { id: 'interpret', label: 'Interpret result' },
                              { id: 'academic', label: 'Make academic' },
                              { id: 'uhpab', label: 'Check UHPAB' }
                            ]
                          : [
                              { id: 'draft', label: 'Draft starter' },
                              { id: 'improve', label: 'Improve' },
                              { id: 'academic', label: 'Make academic' },
                              { id: 'shorten', label: 'Shorten' },
                              { id: 'uhpab', label: 'Check UHPAB' }
                            ]
                    }
                    sectionTools={<>
                      {!formData.chapters._publishedData && projectData?.type==='report' && ['chapter3','chapter4','chapter5'].includes(selectedSection) && <>
                        <ResultsJourney chapters={formData.chapters} title={formData.title} disabled={planBusy}
                          unsaved={isEditing||pendingChanges}
                          open={(section,component)=>void selectComponent(section,component)} />
                        {selectedSection==='chapter4'&&selectedComponent==='demographicCharacteristics'&&
                          <RespondentProfile key={projectId} chapters={formData.chapters} title={formData.title} disabled={planBusy}
                            original={isEditing?temporaryContent:selectedContent} insert={html=>{
                              const original=isEditing?temporaryContent:selectedContent;
                              if(original)setFormData(prev=>({...prev,chapters:{...prev.chapters,_writingUndo:{...prev.chapters._writingUndo,'chapter4.demographicCharacteristics':original}}}));
                              setTemporaryContent(html);setReviewed(false);setIsEditing(true);
                            }}/>}
                        <ResearchSynthesis chapters={isEditing ? {...formData.chapters,[selectedSection]:{...formData.chapters[selectedSection],[selectedComponent]:temporaryContent}} : formData.chapters}
                          section={selectedSection} component={selectedComponent} disabled={planBusy}
                          append={text=>{
                            const original=isEditing?temporaryContent:selectedContent;
                            setTemporaryContent((original||'')+text.split('\n').map(line=>'<p>'+escapeHtml(line)+'</p>').join(''));
                            setReviewed(false);setIsEditing(true);
                          }} />
                      </>}
                      {((selectedSection==='chapter3' && ['studyDesign','researchInstruments'].includes(selectedComponent)) || selectedComponent==='titlePage' || selectedSection==='appendices' || selectedSection==='chapter4') &&
                        <div className="my-3 space-y-2 text-sm">
                          <label className="flex min-h-11 items-center gap-2"><input type="checkbox" disabled={planBusy} checked={formData.chapters._publishedData===true} onChange={event=>{
                            const checked=event.target.checked;
                            setFormData(prev=>({...prev,chapters:{...prev.chapters,_publishedData:checked}}));
                          }}/>Secondary analysis of published records</label>
                          {formData.chapters._publishedData && <p>Describe the records, years, eligibility and source. Include an extraction sheet instead of a questionnaire. For non-applicable appendices, record the reason and request supervisor review. Do not assume an ethics exemption.</p>}
                          {selectedSection==='appendices' && ['maps','pictures','informationSheets','ethicalRequirements'].includes(selectedComponent) && !isEditing && !selectedContent &&
                            <Button variant="outline" disabled={planBusy} onClick={()=>{
                              const reason=window.prompt('Why does this appendix not apply? Your supervisor must confirm this.');
                              if(!reason?.trim())return;
                              setTemporaryContent('<p>Not applicable, pending supervisor review: '+escapeHtml(reason.trim())+'</p>');
                              setReviewed(false);setIsEditing(true);
                            }}>Explain non-applicability</Button>}
                          {selectedSection==='chapter4' && selectedComponent==='objectiveFindings' && <AnnualSeries disabled={planBusy} saved={formData.chapters._annualSeries} onSave={value=>{
                            setFormData(prev=>({...prev,chapters:{...prev.chapters,_annualSeries:value}}));setReviewed(false);
                          }}/>}
                        </div>}
                      {!formData.chapters._publishedData && ((selectedSection==='chapter3' && selectedComponent==='researchInstruments') ||
                        (selectedSection==='appendices' && selectedComponent==='tools') ||
                        (selectedSection==='chapter4' && projectData?.type==='report')) && <StudyData
                        key={projectId+':data:'+selectedSection+':'+selectedComponent}
                        openInstrument={()=>void selectComponent('chapter3','researchInstruments')}
                        type={projectData?.type || 'proposal'} title={formData.title}
                        publish={(findings,format,origin)=>{
                          const chapters=publishAnalysis(formData.chapters,findings,format,origin,formData.title);
                          setFormData(prev=>({...prev,chapters:{...prev.chapters,...chapters}}));
                          setReviewed(false);
                          toast.success('Reviewed results added. Save the project to keep them.');
                        }}
                        section={selectedSection} component={selectedComponent} chapters={formData.chapters} disabled={planBusy}
                        save={items=>setFormData((prev:typeof formData)=>({...prev,chapters:{...prev.chapters,_dataQuestions:items}}))}
                        append={text=>{
                          const original=isEditing?temporaryContent:selectedContent;
                          setTemporaryContent((original||'')+text.split('\n').map(line=>'<p>'+escapeHtml(line)+'</p>').join(''));
                          setReviewed(false);setIsEditing(true);
                        }}
                        register={(title,objectiveKey,chartType,summary,objective)=>registerResult({title,objectiveKey,chartType},summary.rows,summary.valid,describeResponses(summary),objective)}
                      />}
                      {projectData?.type === 'report' && ['chapter4','chapter5'].includes(selectedSection) && <ReportTrace
                        key={projectId}
                        chapters={isEditing ? {...formData.chapters, [selectedSection]: {...formData.chapters[selectedSection], [selectedComponent]: temporaryContent}} : formData.chapters}
                        section={selectedSection} component={selectedComponent}
                        disabled={isSaving || isGenerating || toolsBusy || readingSupport || !!pendingDraft || pendingEvidence}
                        onNavigate={(section, component) => void selectComponent(section, component)}
                      />}
                      {selectedSection === 'chapter2' && <div className="literature-tools">
                        <FrameworkEditor key={'framework:' + projectId}
                          value={formData.chapters._conceptualFramework}
                          disabled={isSaving || isGenerating || toolsBusy || readingSupport || !!pendingDraft}
                          onChange={value => setFormData(previous => ({...previous, chapters: {...previous.chapters, _conceptualFramework: value}}))}
                        />
                        <LiteratureNotes
                          key={'literature:' + projectId}
                          objectives={reviewObjectives(formData.chapters)}
                          sources={sourceItems}
                          groups={Array.isArray(formData.chapters._literatureNotes) ? formData.chapters._literatureNotes : []}
                          disabled={isSaving || isGenerating || toolsBusy || readingSupport || !!pendingDraft}
                          onChange={(groups: ReviewGroup[]) => setFormData(previous => ({
                            ...previous, chapters: {...previous.chapters, _literatureNotes: groups}
                          }))}
                          onSources={() => changeEditorArea('sources')}
                          onObjectives={() => void selectComponent('chapter1','specificObjectives')}
                        />
                      </div>}
                    </>}
                    guidance={<>
                      {/^chapter[1-5]$/.test(selectedSection) && <WritingCoach
                        key={projectId + ':' + selectedSection + ':' + selectedComponent}
                        draft={{title:formData.title,type:projectData?.type || 'proposal',
                          chapters:isEditing ? {...formData.chapters,[selectedSection]:{...formData.chapters[selectedSection],[selectedComponent]:temporaryContent}} : formData.chapters}}
                        section={selectedSection} component={selectedComponent}
                        purpose={guide.purpose} check={guide.check} tense={guide.tense}
                        disabled={planBusy} open={s=>void selectComponent(s.section,s.component)}
                      />}
                      <SectionExplanation key={selectedSection + "." + selectedComponent} guide={guide} />
                    </>}
                    correction={!privateDraftFlow && !isEditing && !fixedSection && selectedContent.trim() &&
                      (/^chapter[1-5]$/.test(selectedSection) || selectedComponent==='tools' || selectedComponent==='abstract') &&
                      !['specificObjectives','generalObjective','researchQuestions'].includes(selectedComponent) &&
                      <SectionCorrection key={projectId+selectedSection+selectedComponent} disabled={planBusy} busy={setToolsBusy}
                        context={{type:projectData.type,section:selectedSection,id:selectedComponent,html:selectedContent,refs:formData.chapters.references?.content||'',sources:formData.chapters._sourcesLibrary,notes:study.prompt}}
                        apply={html=>{
                          setTemporaryContent(html);setReviewed(false);setIsEditing(true);
                          setDraftNotices(study.review(selectedContent,html));
                          toast.success('Correction in editor. Save to keep it or cancel to restore the original.');
                        }}/>}
                    supportingMaterial={writingWorkspace && (!fixedSection || selectedComponent === "researchQuestions" || currentNeeds.length > 0) ? <ChapterSupportingMaterial key={projectId} workspace={writingWorkspace} sectionId={selectedComponent} disabled={isSaving || isGenerating} onChange={updateStudyWorkspace} onReading={setReadingSupport} /> : null}
                    savedReview={!isCurrentComponentAutoFilled && selectedContent?.trim() ? <Button variant="outline" size="sm" className="gap-2" disabled={pendingChanges || pendingEvidence || isEditing || isSaving || isGenerating || toolsBusy || !!pendingDraft || !selectedContent?.trim()} title={pendingChanges || isEditing ? 'Save this section first' : 'Review wording from the saved section'} onClick={() => navigate(`/content-improvement?${new URLSearchParams({ project: projectId!, section: selectedSection, component: selectedComponent })}`)}><Pencil size={16} />Review saved wording</Button> : null}
                    canPrevious={canPreviousStep}
                    canNext={canNextStep}
                    onPrevious={() => goToWorkflowStep(currentStepIndex - 1)}
                    onNext={handleSaveAndNext}
                    onSaveAndNext={handleSaveAndNext}
                    isAutoFilled={isCurrentComponentAutoFilled}
                    isDeferredFinalPage={!!currentStep?.deferred}
                    allowCitation={citationAllowed}
                    pageMeta={pageMeta}
                  /></>
                )}
              </div>
            </section>
          </div>
        </div>
        {sourcesView && <WorkspaceActionDock title={isSaving ? 'Saving project' : pendingChanges || pendingEvidence ? 'Unsaved project changes' : projectSaveLabel(user?.id || '', isSupabaseConfigured)}
          description={hasUnaddedReference ? 'Your reference entry has not been added to the project yet.' : hasUnaddedSource ? 'Your source and current writing will be saved together.' : 'Keep writing, sources and references in this project.'}
          primaryAction={{ label: isSaving ? 'Saving...' : hasUnaddedReference ? 'Finish reference' : hasUnaddedSource ? 'Save source and project' : 'Save project', icon: <Save size={16} />, onClick: handleSave,
            disabled: isSaving || isGenerating || toolsBusy || appendixBusy || !!pendingDraft || (!pendingChanges && !pendingEvidence) }}
          secondaryActions={[{ label: sourcesView ? 'Return to writing' : 'Project sources', icon: <Library size={16} />,
            disabled: isSaving || isGenerating || toolsBusy || appendixBusy || !!pendingDraft,
            onClick: () => changeEditorArea('write') }]}/>}
      </WorkspacePage>
    </DashboardLayout>
  );
};

export default ProjectEdit;
