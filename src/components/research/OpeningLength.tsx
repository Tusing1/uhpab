import { useState } from 'react';
import { checkManually, checkOpeningLength, overHalfPage, type OpeningFit } from '@/lib/openingLength';

export default function OpeningLength({html}:{html:string}) {
  const [busy,setBusy]=useState(false);
  const [last,setLast]=useState<{html:string;fit:OpeningFit}>();
  const result=last?.html===html ? last.fit : undefined;
  async function measure(){
    setBusy(true);
    try{setLast({html,fit:await checkOpeningLength(html)});}
    finally{setBusy(false);}
  }
  return <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
    <span className="text-muted-foreground">Maximum of half a page · UHPAB p. 40</span>
    {html.replace(/<[^>]*>|&nbsp;/g,'').trim() &&
      <button type="button" className="min-h-11 font-medium text-primary underline underline-offset-4" disabled={busy} onClick={measure}>
        {busy?'Checking layout…':'Check length'}
      </button>}
    {result && <p role="status" className={result==='fits'?'w-full text-muted-foreground':'w-full font-medium text-amber-800 dark:text-amber-300'}>
      {result==='fits'?'The text fits within half a page in the A4 preview. Check the final layout after formatting.':result==='over'?overHalfPage:checkManually}
    </p>}
  </div>;
}
