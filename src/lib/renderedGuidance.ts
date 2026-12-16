import type { ManuscriptPdfModel } from './manuscriptPdfModel';
import type { ManuscriptPdfResult } from './manuscriptPdfRuntime';

// Chapters start on separate sheets. Count physical pages, never estimated word equivalents.
export function renderedGuidance(type:'proposal'|'report', model:ManuscriptPdfModel,
  pdf:Pick<ManuscriptPdfResult,'pages'|'pageMap'|'mainStart'>) {
  const warnings:string[]=[];
  const minimum=type==='report'?30:15;
  const count=pdf.pages-pdf.mainStart+1;
  if(count<minimum) warnings.push('From Chapter One through the appendices: '+count+' pages. UHPAB requires at least '+minimum+'. Check for incomplete sections and attachments.');
  const starts=new Map<string,number>();
  for(const block of model.blocks) {
    if(block.kind!=='paragraph'||block.region!=='main'||!block.level) continue;
    const match=block.runs.map(r=>r.text).join('').trim().match(/^CHAPTER\s+(TWO|THREE)\b/i);
    if(match) starts.set(match[1].toUpperCase(),pdf.pageMap[block.id]);
  }
  const two=starts.get('TWO'),three=starts.get('THREE');
  if(!two || !three || three<=two) warnings.push('Check Chapter Two manually. Its page range could not be verified.');
  else if(three-two<5) warnings.push('Chapter Two spans '+(three-two)+' of the required 5 pages. Compare more evidence for each objective and explain the local gap.');
  return warnings;
}
