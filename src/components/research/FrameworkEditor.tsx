import { useMemo } from 'react';
import { frameworkImage, frameworkIssue, readFramework, type StudyFramework } from '@/lib/studyFramework';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

export default function FrameworkEditor({value, disabled, onChange}: {
  value: unknown; disabled:boolean; onChange:(next:StudyFramework)=>void;
}) {
  const data=readFramework(value);
  const preview=useMemo(()=>{
    if (!data.enabled) return null;
    const issue=frameworkIssue(data);
    if (issue) return issue;
    try {return frameworkImage(data).url;}
    catch(e) {return e instanceof Error?e.message:'Preview unavailable.';}
  },[data.enabled,data.factors,data.context,data.outcome,!!data.explanation.trim()]);
  const update=(fields:Partial<StudyFramework>)=>onChange({...data,...fields});
  return <details className="my-4 border-y py-3 text-sm">
    <summary className="cursor-pointer font-semibold">Conceptual framework <span className="font-normal text-muted-foreground"> · {data.enabled ? 'Included in Chapter Two' : 'Optional'}</span></summary>
    <fieldset disabled={disabled} className="mt-4 min-w-0 space-y-4">
      <label className="flex items-center gap-2"><input type="checkbox" checked={data.enabled} onChange={e=>update({enabled:e.target.checked})}/>Include the figure in Word and PDF</label>
      {data.enabled && <>
        <label className="block">Study factors (one per line, up to six)<Textarea className="mt-1" rows={4} value={data.factors} onChange={e=>update({factors:e.target.value})}/></label>
        <label className="block">Outcome<Input className="mt-1" value={data.outcome} maxLength={75} onChange={e=>update({outcome:e.target.value})}/></label>
        <label className="block">Context (optional)<Input className="mt-1" value={data.context} maxLength={105} onChange={e=>update({context:e.target.value})}/></label>
        <label className="block">Explanation below the figure<Textarea className="mt-1" value={data.explanation} onChange={e=>update({explanation:e.target.value})}/></label>
        {preview?.startsWith('data:') ? <img className="mx-auto w-full max-w-[540px]" src={preview} alt={'Study factors: '+data.factors+'. Outcome: '+data.outcome+'. '+data.context}/> : <p role="status" className="text-amber-900">{preview}</p>}
      </>}
    </fieldset>
  </details>;
}
