import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { doiIn, compareRecord, lookupSource, type SourceCandidate } from '@/lib/sourceReview';

export function SourceLookup({onAdd}:{onAdd:(record:SourceCandidate)=>boolean}) {
  const [query,setQuery]=useState('');
  const [results,setResults]=useState<SourceCandidate[]>([]);
  const [notice,setNotice]=useState('');
  const [pending,setPending]=useState(false);
  const current=useRef<AbortController>();
  useEffect(()=>()=>current.current?.abort(),[]);
  const reset=()=>{
    current.current?.abort();
    current.current=undefined;
    setPending(false);
    setResults([]);
    setNotice('');
  };
  const search=async()=>{
    reset();
    const controller=new AbortController();
    current.current=controller;
    setPending(true);
    let expired=false;
    const timeout=window.setTimeout(()=>{expired=true;controller.abort();},15000);
    try {
      const candidates=await lookupSource(query,controller.signal);
      if(!controller.signal.aborted) setResults(candidates);
    } catch(err) {
      if(current.current===controller && (!controller.signal.aborted || expired)) {
        setNotice(expired?'Lookup timed out. Retry or enter the published details manually.':
          err instanceof Error ? err.message : 'Crossref is unavailable. Check your connection.');
      }
    } finally {
      clearTimeout(timeout);
      if(current.current===controller) setPending(false);
    }
  };
  return <div className="min-w-0 space-y-2 rounded-lg border bg-muted/20 p-3 text-sm [overflow-wrap:anywhere]">
    <label className="block font-medium" htmlFor="reference-lookup">Find a publication</label>
    <Input id="reference-lookup" placeholder="DOI or exact title" value={query} maxLength={400}
      onChange={e=>{reset();setQuery(e.target.value);}}/>
    <p className="text-xs leading-5 text-muted-foreground">Only this search goes to Crossref. Use public titles or DOIs. Enter websites manually.</p>
    <Button type="button" variant="outline" className="min-h-11 w-full" disabled={!query.trim()} onClick={pending?reset:search}>
      {pending?'Cancel lookup':'Look up in Crossref'}
    </Button>
    <p role="status">{pending?'Searching…':notice || (results.length ? 'Compare the record with the original publication before adding it. A match cannot verify a claim.' : '')}</p>
    {results.map(candidate=><div key={candidate.doi} className="space-y-2 border-t pt-3">
      <p>{candidate.reference}</p>
      <a className="block py-2 text-primary underline" href={candidate.url} target="_blank" rel="noopener noreferrer">Open DOI record</a>
      <Button variant="outline" type="button" className="h-auto min-h-11 w-full whitespace-normal"
        onClick={()=>{if(onAdd(candidate)){reset();setQuery('');setNotice('Added to your draft. Save the project to keep it.');}}}>Add this reference</Button>
    </div>)}
  </div>;
}

export function CheckSavedDoi({reference}:{reference:string}) {
  const doi=doiIn(reference);
  const [record,setRecord]=useState<SourceCandidate>();
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const current=useRef<AbortController>();
  useEffect(()=>()=>current.current?.abort(),[]);
  if (!doi) return null;
  const check=async()=>{
    const controller=new AbortController();
    current.current=controller;
    const timeout=window.setTimeout(()=>controller.abort(),15000);
    setBusy(true);
    setNotice('');
    try {
      const [candidate]=await lookupSource(doi,controller.signal);
      if(!controller.signal.aborted)setRecord(candidate);
    } catch {
      setNotice('Unable to compare this DOI. Check the publisher page. A missing record does not prove a source is false.');
    } finally {clearTimeout(timeout);setBusy(false);}
  };
  const difference=record?compareRecord(reference,record):[];
  return <div className="text-sm [overflow-wrap:anywhere]">
    {!record && <button type="button" disabled={busy} onClick={check} className="min-h-11 text-left font-medium text-primary underline">{busy?'Checking…':'Compare DOI with Crossref'}</button>}
    <div role="status">{notice}{record && <div className="space-y-2 rounded-md bg-muted p-3">
      <strong>{difference.length?'Compare '+difference.join(', '):'DOI, title, year and first author matched'}</strong>
      <p>{record.reference}</p>
      <a className="text-primary underline" href={record.url} target="_blank" rel="noopener noreferrer">Read the original to check the claim</a>
    </div>}</div>
  </div>;
}
