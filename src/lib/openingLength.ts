import { manuscriptPlainText } from './manuscriptContent';
import { selectedManuscriptFonts } from './manuscriptPdfFonts';

export const overHalfPage = 'Section 2.0 exceeds half a page. Keep the outcome and the cited finding. Move detailed comparisons to 2.1 (UHPAB p. 40).';
export const checkManually = 'Check the formatted copy of 2.0. The app could not measure the half-page limit on this device.';
export type OpeningFit = 'fits'|'over'|'unknown';

// PDF layout is independent of the phone or desktop viewport. The manuscript
// export repeats the check with the final rich text, font and paragraph spacing.
export async function checkOpeningLength(html: string): Promise<OpeningFit> {
  if (!html || typeof Worker==='undefined') return 'unknown';
  const paragraphs=html.split(/<\/(?:p|div)>|\n\s*\n/i).map(block=>
    block.split(/<br\s*\/?>/i).map(manuscriptPlainText).join('\n').trim()
  ).filter(Boolean).map(text=>({runs:[{text}],single:false,spaceAfter:6,alignment:'justify'}));
  if(!paragraphs.length) return 'unknown';
  return new Promise<OpeningFit>(resolve=>{
    let worker:Worker|undefined;
    const finish=(result:OpeningFit)=>{
      clearTimeout(timeout);
      worker?.terminate();
      resolve(result);
    };
    const timeout=setTimeout(()=>finish('unknown'),20000);
    try {
      worker=new Worker(new URL('../workers/manuscriptPdf.worker.ts',import.meta.url),{type:'module'});
      worker.onmessage=({data})=>finish(data?.type==='opening' && typeof data.fits==='boolean' ? data.fits?'fits':'over' : 'unknown');
      worker.onerror=()=>finish('unknown');
      worker.postMessage({type:'opening',paragraphs,fonts:selectedManuscriptFonts()});
    } catch {finish('unknown');}
  });
}

export async function requireOpeningFit(html:string) {
  const fit=await checkOpeningLength(html);
  if(fit==='over') throw new Error(overHalfPage+' Your existing text is unchanged.');
  return fit;
}
