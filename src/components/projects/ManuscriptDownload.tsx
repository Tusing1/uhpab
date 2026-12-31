import { configureBundledFonts } from '@/lib/manuscriptPdfFonts';
import {DocumentReview} from './DocumentReview';
import { Download, Loader2, MessageSquareWarning } from 'lucide-react';
import { useReportProblem } from '@/contexts/feedbackContextValue';
import { Button } from '@/components/ui/button';
import { academicConsistency } from '@/lib/academicConsistency';
import { reportReview } from '@/lib/resultReview';
import { reportReadiness } from '@/lib/fullReport';
import { PriorFigures } from '@/components/research/ResultChanges';
import type { StudentPlan, PlanStep } from '@/lib/studentPlan';
import { useEffect, useRef, useState, useMemo } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { configureInstalledManuscriptFonts, configureManuscriptFonts, installedFontAccessAvailable, manuscriptFontsReady } from '@/lib/manuscriptPdfFonts';

import type {ExportMap} from '@/lib/appendixAssets';
type ManuscriptDownloadProps = {
  title: string;
  plan: StudentPlan | null;
  chapters: Record<string, unknown>;
  openStep: (step:PlanStep)=>void;
  projectType: 'proposal' | 'report';
  busy: boolean;
  reviewCopy: boolean;
  setReviewCopy: (value:boolean)=>void;
  disabled?: boolean;
  disabledReason?: string;
  onDownload: (compact:boolean,map?:ExportMap) => void | Promise<void>;
  onDownloadPdf: (compact:boolean,map?:ExportMap) => void | Promise<void>;
  onReviewCorrections?: () => void;
};

export function focusManuscriptDownloads() {
  const panel=document.getElementById('manuscript-downloads');
  const parent=panel?.closest('details');
  if(parent) parent.open=true;
  panel?.focus({preventScroll:true});
  panel?.scrollIntoView({block:'start'});
}

export function ManuscriptDownload({ title, plan, chapters, openStep, projectType, busy, reviewCopy, setReviewCopy, disabled = false, disabledReason, onDownload, onDownloadPdf, onReviewCorrections }: ManuscriptDownloadProps) {
  const [mapFile,setMapFile]=useState<File>();
  const [caption,setCaption]=useState('');
  const exportMap=mapFile ? {file:mapFile,caption} : undefined;
  const needsCaption=!!mapFile && !caption.trim();
  const [compactResults,setCompactResults] = useState(true);
  const feedback=useReportProblem();
  const review = useMemo(()=>plan && academicConsistency(plan,chapters,projectType,compactResults),[plan,chapters,projectType,compactResults]);
  const gate = useMemo(()=>plan && projectType==='report' ? reportReview(plan,chapters,title) : null,[plan,chapters,projectType,title]);
  const missingEvidence = useMemo(()=>projectType==='report'
    ? reportReadiness(title,chapters).evidence.filter(e=>!e.attached).map(e=>e.key==='similarityReport'?'similarity report':'ethics evidence')
    : [],[title,chapters,projectType]);
  useEffect(()=>{ if(gate?.reason && !reviewCopy) setReviewCopy(true); },[gate,reviewCopy,setReviewCopy]);
  const [fontOpen, setFontOpen] = useState(false), [fontBusy, setFontBusy] = useState(false), [fontError, setFontError] = useState('');
  const fontRequest = useRef<AbortController | null>(null);
  useEffect(() => () => { fontRequest.current?.abort(); fontRequest.current = null; }, []);
  const changeFontOpen = (open: boolean) => {
    fontRequest.current?.abort(); fontRequest.current = null;
    setFontBusy(false); setFontError(''); setFontOpen(open);
  };
  const downloadPdf = () => { if (manuscriptFontsReady()) void onDownloadPdf(compactResults,exportMap); else changeFontOpen(true); };
  const fonts = async (files?: FileList|'tinos') => {
    fontRequest.current?.abort();
    const request = new AbortController();
    fontRequest.current = request;
    setFontBusy(true); setFontError('');
    try {
      if (files==='tinos') await configureBundledFonts(request.signal);
      else if (files) await configureManuscriptFonts(Array.from(files), request.signal);
      else await configureInstalledManuscriptFonts(request.signal);
      if (fontRequest.current !== request || request.signal.aborted) return;
      setFontOpen(false); await onDownloadPdf(compactResults,exportMap);
    }
    catch (error) { if (fontRequest.current === request && !request.signal.aborted) setFontError(error instanceof Error ? error.message : 'The fonts could not be read. Choose DOCX instead.'); }
    finally { if (fontRequest.current === request) { fontRequest.current = null; setFontBusy(false); } }
  };
  return <section id="manuscript-downloads" tabIndex={-1} aria-label={`Whole ${projectType} download`} className="min-w-0 scroll-mt-[calc(var(--workspace-header-height,4rem)+1rem)] space-y-3 border-y py-4 focus:outline focus:outline-2 focus:outline-offset-4 focus:outline-primary">
    <Dialog open={fontOpen} onOpenChange={changeFontOpen}><DialogContent className="max-h-[90dvh] overflow-y-auto [&>*]:min-w-0 [&_button]:whitespace-normal [&_button]:h-auto"><DialogHeader><DialogTitle>Choose a PDF font</DialogTitle><DialogDescription>
      Tinos needs no setup. If your school requires Times New Roman, use that family or download Word. Local fonts stay on this device.
    </DialogDescription></DialogHeader>
      <Button type="button" variant="outline" disabled={fontBusy} onClick={()=>fonts('tinos')}>Create PDF with Tinos</Button>
      {fontBusy && <button type="button" className="min-h-11 text-sm underline" onClick={()=>changeFontOpen(true)}>Cancel font request</button>}
      {!installedFontAccessAvailable() && <Button onClick={() => { changeFontOpen(false); void onDownload(compactResults,exportMap); }}>Download DOCX instead</Button>}
      {installedFontAccessAvailable() && <Button type="button" disabled={fontBusy} onClick={() => fonts()}>{fontBusy ? 'Reading fonts...' : 'Use installed Times New Roman'}</Button>}
      <label className="space-y-2 text-sm font-medium">Regular, bold, italic and bold italic TTF files<input aria-label="Times New Roman font files" type="file" multiple accept=".ttf" disabled={fontBusy} className="block w-full min-w-0 rounded border p-3" onChange={event => { if (event.target.files?.length) void fonts(event.target.files); event.target.value = ''; }}/></label>
      {fontError && <p role="alert" className="text-sm text-destructive">{fontError}</p>}
      {installedFontAccessAvailable() && <Button variant="outline" onClick={() => { changeFontOpen(false); void onDownload(compactResults,exportMap); }}>Download DOCX instead</Button>}
    </DialogContent></Dialog>
    <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1 basis-64">
        <h2 className="text-base font-semibold">Download your {projectType}</h2>
        {plan&&<div className="my-2 text-sm [overflow-wrap:anywhere]">
          <p>{plan.audit.matchedCount} distinct citation matches · {plan.audit.missing.length} unmatched · {plan.audit.repeated.length} ambiguous · {plan.audit.incomplete.length} incomplete entries</p>
          {plan.audit.matchedCount<20&&<p>Check the minimum of 20 cited references. Matches do not verify the claims.</p>}
          {!!(plan.audit.missing.length||plan.audit.repeated.length||plan.audit.incomplete.length)&&
            <button type="button" className="min-h-11 text-left font-medium text-primary underline" disabled={busy||disabled} onClick={()=>openStep(plan.refs)}>Review reference list</button>}
        </div>}
        {review?.findings.some(f=>!f.pending)&&<div className="my-3 border-l-2 border-amber-500 pl-3 text-sm [overflow-wrap:anywhere]">
          <strong>Check before submission</strong>
          {review.findings.filter(f=>!f.pending).slice(0,2).map(({message,targets},i)=><div key={i}>
            <p>{message}</p>
            <button type="button" disabled={busy||disabled} className="min-h-11 text-left font-medium text-primary underline" onClick={()=>openStep(targets[0])}>Open {targets[0].label}</button>
          </div>)}
        </div>}
        {!chapters._publishedData && !(Array.isArray(chapters._appendixAttachments)&&chapters._appendixAttachments.some(a=>a?.appendixKey==='maps')) &&
          <details className="mt-2 min-w-0 text-sm">
            <summary className="cursor-pointer py-3 font-medium">Study area map {mapFile?'(selected)':'(optional)'}</summary>
            <p className="text-muted-foreground">For these downloads only. The map is not uploaded or saved to the project.</p>
            <input type="file" aria-label="Study area map" accept="image/png,image/jpeg" disabled={busy} className="my-2 block w-full min-w-0 max-w-full rounded border p-2"
              onChange={e=>{setMapFile(e.target.files?.[0]);setCaption('');}}/>
            {mapFile && <label className="block">Map caption and source
              <input required maxLength={200} disabled={busy} value={caption} onChange={e=>setCaption(e.target.value)} className="my-1 block min-h-11 w-full rounded border bg-background p-2" />
            </label>}
          </details>}
        <label className="mt-2 block text-sm">Cover and declaration
          <select disabled={busy} className="mt-1 block min-h-11 w-full rounded-md border bg-background p-2 text-base sm:text-sm" value={reviewCopy?'review':'award'} onChange={e=>setReviewCopy(e.target.value==='review')}>
            <option value="review">Review copy (not submitted)</option>
            <option value="award" disabled={!!gate?.reason}>Award submission copy</option>
          </select>
        </label>
        {projectType==='report' && Array.isArray(chapters._tableFigureRegister) && chapters._tableFigureRegister.length>2 &&
          <label className="mt-2 flex min-h-11 items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={compactResults} disabled={busy||fontOpen} onChange={e=>setCompactResults(e.target.checked)}/>
            Group compatible response tables by objective and omit duplicate charts in this copy
          </label>}
        {gate?.reason && <div className="mt-2 text-sm">
          <p className="font-medium text-amber-900">{gate.reason}</p>
          {gate.pending.length>0 && <details>
            <summary className="cursor-pointer py-3">{gate.pending.length} sections to check</summary>
            {gate.pending.map(s=><button type="button" key={s.section+s.component} disabled={disabled||busy} onClick={()=>openStep(s)} className="block min-h-11 text-left text-primary underline">{s.label}</button>)}
          </details>}
        </div>}
        {gate && <PriorFigures items={gate.discrepancies} open={openStep} disabled={disabled||busy}/>}
        {!!missingEvidence.length && <p className="mt-2 text-sm text-muted-foreground">
          No {missingEvidence.join(' or ')} attached. Include required files separately if needed.
        </p>}
        {!reviewCopy && <p className="mt-2 text-sm font-medium" role="status">
          {review?.empty ? review.empty+(review.empty===1?' section has no text. ':' sections have no text. ') : ''}Check the declaration and signed approvals. Downloading does not submit your work.
        </p>}
        {reviewCopy && <p className="mt-1 text-sm text-muted-foreground">The review copy replaces the cover, declaration and approval text. Other sections may still identify you. Check unfinished sections and missing attachments before submission.</p>}
      </div>
      <div className="grid w-full min-w-0 gap-2 sm:w-auto">
      <Button className="min-h-11 max-w-full gap-2 whitespace-normal text-left" disabled={busy || disabled || needsCaption} title={disabled ? disabledReason : 'Download the whole saved manuscript as PDF'} onClick={downloadPdf}>
        {busy ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <Download className="h-4 w-4 shrink-0" />}
        {busy ? 'Preparing manuscript...' : `Download ${projectType} PDF`}
      </Button>
      <Button variant="outline" className="min-h-11 max-w-full gap-2 whitespace-normal text-left" disabled={busy || disabled || needsCaption} title={disabled ? disabledReason : 'Download the whole saved manuscript as DOCX'} onClick={()=>onDownload(compactResults,exportMap)}>
        {busy ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <Download className="h-4 w-4 shrink-0" />}
        {busy ? 'Please wait...' : `Download ${projectType} DOCX`}
      </Button>
      </div>
    </div>
    {disabled && disabledReason && <p role="status" className="text-sm text-muted-foreground">{disabledReason}</p>}
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      {onReviewCorrections && <Button type="button" variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal" disabled={busy} onClick={onReviewCorrections}>Review manuscript corrections</Button>}
      <Button type="button" variant="ghost" className="h-auto min-h-11 max-w-full gap-2 whitespace-normal" onClick={()=>feedback({tool:'projects',stage:'export'})}>
        <MessageSquareWarning size={16} aria-hidden="true"/>Report a Word or PDF issue
      </Button>
    </div>
    {review && <details className="min-w-0 border-b pb-2 text-sm">
      <summary className="cursor-pointer py-3 font-semibold">
        Academic consistency <span className="ml-1 font-normal text-muted-foreground">{review.findings.length} to review · {review.total-review.empty}/{review.total} sections with text</span>
      </summary>
      <p className="pb-2 text-muted-foreground">Checks readable text and labelled tables. Empty sections are not assessed. This is not a grade or verification of sources or approvals.</p>
      <ul className="divide-y">
        {review.findings.map(({rule,message,pending,targets},i)=><li key={rule+i} className="py-3 [overflow-wrap:anywhere]">
          <strong className={pending?'text-muted-foreground':'text-amber-800'}>{pending?'Confirm':'Check'}: </strong>{message}
          <div className="flex flex-wrap gap-x-4">
            {targets.map(s=><button key={s.section+'.'+s.component} type="button" disabled={busy || disabled} className="min-h-11 text-left font-medium text-primary underline underline-offset-4 disabled:opacity-60" onClick={()=>openStep(s)}>{s.label}</button>)}
          </div>
        </li>)}
      </ul>
    </details>}
    {plan && projectType==='proposal' && <DocumentReview collection steps={plan.steps} disabled={busy||!!disabled} openStep={openStep}/>}
    {plan && projectType==='proposal' && <DocumentReview depth steps={plan.steps} disabled={busy||!!disabled} openStep={openStep}/>}
    {plan && projectType==='proposal' && <DocumentReview steps={plan.steps} disabled={busy||!!disabled} openStep={openStep}/>}
    <details className="text-sm">
      <summary className="min-h-11 cursor-pointer py-3 font-medium">Before submitting</summary>
      <div className="max-w-3xl space-y-2 pb-2 text-muted-foreground">
        <p>Check the cover, tables, figures, references and unfinished sections. Word uses Times New Roman. PDF uses the font you choose, including the portable Tinos option. Page numbers may differ between formats.</p>
        <p>Keep the DOCX for future corrections. Exporting does not mark unfinished work as complete or verify references or approvals.</p>
      </div>
    </details>
  </section>;
}
