import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { assistedChapterDraft } from '@/lib/assistedChapterDraft';
import { studentWriting, writingNotice } from '@/lib/studentWriting';
import { manuscriptPlainText } from '@/lib/manuscriptContent';
import { checkManually } from '@/lib/openingLength';
import { exampleWorkspace, exampleManuscript, type Example } from '../../scripts/phase40-fixture';
import cases from '../../scripts/phase40-cases.json';

type Review = { provider:string; status:string; paragraph:string; file?:Blob; issue?:string };
const failure = (error:unknown) => error instanceof Error ? error.message : 'Could not finish the check.';
const action = 'inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-2 font-semibold text-sm disabled:opacity-50 focus-visible:outline focus-visible:outline-offset-4';

async function review(example:Example, live:boolean):Promise<Review> {
  let provider = live ? 'No reply' : 'Fixed example';
  let paragraph = '';
  let attempted = false;
  try {
    const draft = await assistedChapterDraft(exampleWorkspace(example),'introduction','draft',{
      search:async()=>[],
      research:async()=>{throw Error('Use only the paper supplied for this check.')},
      generate:async prompt=>{
        if (!live) return '<p>'+example.opening+'</p>';
        if (attempted) throw Error('A second writing request was prevented.');
        attempted = true;
        const response = await studentWriting(prompt);
        provider = response.provider || 'Provider unknown';
        paragraph = manuscriptPlainText(response.text);
        return response.text || '';
      }
    });
    paragraph = manuscriptPlainText(draft.text);
    if (draft.cited.length!==1 || draft.cited[0].pmid!==example.pmid) throw Error('The citation does not match the assigned paper.');
    const status = [
      paragraph.split(/\s+/).length+' words', 'APA source matched',
      draft.notices.includes(checkManually) ? 'Measure layout manually' : 'Fits half a page in the app',
      paragraph.includes(example.rate) ? 'Target figure present' : 'Check which finding was used'
    ].join(' · ');
    try {
      const { buildTemplateDocx } = await import('@/lib/api');
      const file = await buildTemplateDocx('proposal',exampleManuscript(draft));
      return {provider, paragraph, status, file};
    } catch (err) {
      return {provider, paragraph, status, issue:'Word export failed. '+failure(err)};
    }
  } catch(err) {
    return {provider, paragraph, status:'Withheld', issue:failure(err)};
  }
}

function WordFile({file, name}:{file:Blob;name:string}) {
  const [href,setHref]=useState('');
  useEffect(()=>{
    const url=URL.createObjectURL(file);
    setHref(url);
    return ()=>URL.revokeObjectURL(url);
  },[file]);
  return href ? <a className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline" href={href} download={name+'-review-only.docx'}>Download Word sample</a> : null;
}

export default function Phase40Review() {
  const [results,setResults]=useState<Record<string,Review>>({});
  const [busy,setBusy]=useState('');
  const [allowance,setAllowance]=useState('');
  const [enabled,setEnabled]=useState(false);
  const lock=useRef(false);
  const [cooldown,setCooldown]=useState(false);
  useEffect(()=>{
    if (!cooldown) return;
    const id=window.setTimeout(()=>setCooldown(false),10500);
    return ()=>window.clearTimeout(id);
  },[cooldown]);

  async function checkService() {
    if(lock.current) return;
    lock.current=true;
    setBusy('service');
    setEnabled(false);
    try {
      const status=await studentWriting();
      setAllowance([status.primary || 'Unknown service',status.fallback?'Gemini may answer if DeepSeek is unavailable.':'',writingNotice(status)].filter(Boolean).join(' '));
      setEnabled(status.primary==='DeepSeek' && status.remaining>0);
    } catch(error){setAllowance(failure(error))}
    finally {setBusy('');lock.current=false}
  }

  async function run(example:Example, live:boolean) {
    if(lock.current || (live && (!enabled || cooldown))) return;
    lock.current=true;
    const id=example.key+(live?'-live':'-fixed');
    setBusy(id);
    try {
      const result=await review(example,live);
      setResults(prev=>({...prev,[id]:result}));
    } finally {
      if(live) {setCooldown(true);setAllowance('Check the allowance again for the current balance.')}
      setBusy('');
      lock.current=false;
    }
  }

  const summary=Object.entries(results).map(([id,r])=>[id+' · '+r.provider,r.status,r.issue,r.paragraph].filter(Boolean).join('\n')).join('\n\n');
  return <main data-test="phase40-audit-only" className="mx-auto max-w-3xl space-y-6 px-4 py-8 text-foreground sm:px-8 sm:py-12">
    <header className="space-y-3">
      <div className="flex items-center justify-between text-sm"><span className="font-semibold text-primary">UHPAB Study · Phase 40 preview</span><Link className="underline" to="/dashboard">Dashboard</Link></div>
      <h1 className="text-3xl font-bold tracking-tight">Literature review introduction</h1>
      <p>Check section 2.0 against <a className="font-medium underline" href="/uhpab-research-guidelines.pdf#page=54" target="_blank" rel="noreferrer">UHPAB page 40</a>. Look for the outcome, a finding with its author and year, and the themes under review. Keep it within half a page.</p>
      <p className="text-sm text-muted-foreground">The sites are fictional. These checks use public research notes and leave your projects unchanged. Results disappear when you leave. Compare the figures and groups with the paper before accepting any wording.</p>
    </header>
    <aside className="space-y-3 rounded-xl border bg-muted/40 p-5">
      <h2 className="font-semibold">Try a free example first</h2>
      <p className="text-sm">The fixed examples and allowance check are free. Each live draft uses one writing attempt. Only replies labelled DeepSeek count towards the DeepSeek review.</p>
      <button className={action+' border bg-background'} disabled={!!busy} onClick={checkService}>{busy==='service'?'Checking…':'Check writing allowance'}</button>
      <p role="status" className="text-sm">{allowance} {cooldown?'Please wait 10 seconds before the next draft.':''}</p>
    </aside>
    {cases.map((example,i)=><article className="space-y-4 rounded-2xl border bg-card p-5 sm:p-7" key={example.key}>
      <h2 className="text-lg font-semibold">{i+1}. {example.title}</h2>
      <div className="space-y-2 border-l-2 border-primary pl-4 text-sm leading-6"><p>{example.notes}</p>
        <a className="font-medium text-primary underline" target="_blank" rel="noreferrer" href={'https://pubmed.ncbi.nlm.nih.gov/'+example.pmid+'/'}>Read the study {example.citation}</a>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <button className={action+' border'} disabled={!!busy} onClick={()=>run(example,false)}>{busy===example.key+'-fixed'?'Checking…':'Check fixed example'}</button>
        <button className={action+' bg-primary text-primary-foreground'} disabled={!!busy||!enabled||cooldown} onClick={()=>run(example,true)}>{busy===example.key+'-live'?'Drafting…':'Run live draft · 1 attempt'}</button>
      </div>
      <div aria-live="polite" className="space-y-3">{['-fixed','-live'].map(suffix=>{
        const id=example.key+suffix;
        const r=results[id];
        return r && <section className="space-y-2 border-t pt-4" key={id}>
          <h3 className="font-semibold">{r.provider}</h3>
          <p className="text-sm text-muted-foreground">{r.status}</p>
          {r.issue && <p className="font-medium text-destructive">{r.issue}</p>}
          {r.paragraph && <p className="break-words font-serif text-lg leading-relaxed">{r.paragraph}</p>}
          {r.file && <><p className="break-words text-sm">{example.reference} https://doi.org/{example.doi}</p><WordFile file={r.file} name={id}/></>}
        </section>;
      })}</div>
    </article>)}
    {summary && <div><label className="font-semibold" htmlFor="review-summary">Review notes to copy</label>
      <textarea id="review-summary" className="mt-2 block w-full rounded-xl border bg-background p-4 text-sm" readOnly rows={10} value={summary} onFocus={event=>event.target.select()}/></div>}
  </main>;
}
