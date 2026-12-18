import type { ManuscriptPdfModel } from './manuscriptPdfModel';
import type { ManuscriptPdfResult } from './manuscriptPdfRuntime';

// Chapters start on separate sheets. Count physical pages, never estimated word equivalents.
export function renderedGuidance(type:'proposal'|'report', model:ManuscriptPdfModel,
  pdf:Pick<ManuscriptPdfResult,'pages'|'pageMap'|'mainStart'|'openingFit'>) {
  const warnings:string[]=[];
  if(pdf.openingFit==='over') warnings.push('Section 2.0 exceeds half a page in this PDF. Keep the overview of the outcome and the cited finding. Move detailed comparisons to 2.1 (UHPAB p. 40).');
  if(pdf.openingFit==='unknown') warnings.push('Check section 2.0 in the PDF. Its half-page maximum could not be verified automatically (UHPAB p. 40).');
  const minimum=type==='report'?30:15;
  const count=pdf.pages-pdf.mainStart+1;
  if(count<minimum) warnings.push('From Chapter One through the appendices: '+count+' pages. UHPAB requires at least '+minimum+'. Check for incomplete sections and attachments.');
  const starts=new Map<string,number>();
  for(const block of model.blocks) {
    if(block.kind!=='paragraph'||block.region!=='main'||!block.level) continue;
    const title=block.runs.map(r=>r.text).join('').trim();
    const match=title.match(/^CHAPTER\s+(TWO|THREE)\b/i);
    if(starts.has('TWO') && !starts.has('THREE') && /^2\.1(?:\s|$)/.test(title)) starts.set('BODY',pdf.pageMap[block.id]);
    if(match) starts.set(match[1].toUpperCase(),pdf.pageMap[block.id]);
  }
  const two=starts.get('TWO'),three=starts.get('THREE');
  if(!two || !three || three<=two) warnings.push('Check Chapter Two manually. Its page range could not be verified.');
  else if(three-two<5) warnings.push('Chapter Two spans '+(three-two)+' of the required 5 pages. Compare more evidence for each objective and explain the local gap.');
  else {
    const body=starts.get('BODY');
    if(!body || body<two || body>=three) warnings.push('Check section 2.1 manually. Its five-page minimum excludes the introduction.');
    else if(three-body<5) warnings.push('Section 2.1 spans only '+(three-body)+' pages. The literature body needs at least five pages excluding the introduction.');
  }
  return warnings;
}
