import { useState } from 'react';
import {ObjectiveWriting} from './ObjectiveWriting';
import {managedWriting} from '@/lib/studentWriting';
import { Button } from '@/components/ui/button';
import { reviewObjectives } from '@/lib/literatureNotes';
import { percentageChecks } from '@/lib/researchCompanion';
import {
  alreadyAppended, synthesisPreviews, synthesisStage, synthesisText, type SynthesisPreview,
  guidedDraft, noteCitation, existingPassage, type DraftInputs,
} from '@/lib/researchSynthesis';

type Props = {
  chapters: Record<string, any>;
  section: string;
  component: string;
  disabled: boolean;
  append: (text: string) => void;
};

function Measure({ preview, disabled, append }: Pick<Props, 'disabled' | 'append'> & { preview: SynthesisPreview }) {
  const [answer, setAnswer] = useState('');
  const [manual, setManual] = useState(false);
  const [fields, setFields] = useState<DraftInputs>({});
  const [added, setAdded] = useState('');
  const text = manual ? synthesisText(preview, answer) : guidedDraft(preview, fields);
  const existing = existingPassage(preview);
  const issues = percentageChecks(text);
  const field = (key: Exclude<keyof DraftInputs,'source'>, label: string, hint: string) =>
    <label className="block space-y-1" key={key}>
      <span className="font-medium">{label}</span>
      <input className="block w-full min-w-0 rounded-md border bg-background p-2 text-base" disabled={disabled}
        placeholder={hint} value={fields[key] ?? ''} onChange={e=>setFields({...fields,[key]:e.target.value})}/>
    </label>;
  const duplicate = !!text && (added === text || alreadyAppended(preview, text));
  return <div className="min-w-0 space-y-2 py-3">
    <h4 className="font-semibold">{preview.title}</h4>
    <p>{preview.objective}</p>
    {preview.blocked ? <p role="status" className="text-muted-foreground">{preview.blocked}</p> :
      existing ? <div role="status"><p>{existing==='present' ? 'Already in this draft. Compare your wording with the current result before saving.' :
        'A paragraph already uses this heading. Check it against the latest results before continuing.'}</p>
        <p className="mt-1 text-muted-foreground">{preview.summary}</p></div> : <>
      {preview.prompt && <blockquote className="border-l-2 pl-3">
        <strong>Chapter Four</strong>
        <p>{preview.summary}</p>
      </blockquote>}
      {preview.prompt && <div className="flex flex-wrap gap-2">
        {['Guided draft','Write my own'].map((mode,i)=><Button key={mode} type="button" disabled={disabled}
          aria-pressed={manual===!!i} variant={manual===!!i?'default':'outline'} onClick={()=>setManual(!!i)}>{mode}</Button>)}
      </div>}
      {!manual && preview.stage==='discussionOfFindings' && <>
        <fieldset className="space-y-2">
          <legend className="font-medium">Choose a Chapter Two finding you have checked</legend>
          {!preview.notes.length && <p>No located note for this objective. Link a literature finding and its page or table first.</p>}
          {preview.notes.map((note,i)=>{
            const cite=noteCitation(preview,i);
            return <label key={i} className="flex items-start gap-2 border-l-2 pl-2">
              <input type="radio" className="mt-1" disabled={!cite||disabled} checked={fields.source===i}
                onChange={()=>setFields({source:i})}/>
              <span>{note.finding} <strong>{cite}</strong>
                <span className="block text-muted-foreground">{note.reference} {note.location}</span>
                {!cite && 'Check the author, date and matching citation in Chapter Two.'}</span>
            </label>;
          })}
        </fieldset>
        {fields.source!==undefined && <>
          {field('comparison','How do the findings compare?', 'Explain the similarity or difference.')}
          {field('interpretation','Your interpretation','Consider differences in setting or measurement.')}
        </>}
      </>}
      {!manual && preview.stage==='recommendations' && <div className="grid gap-3 md:grid-cols-2">
        {field('actor','Who should act?', 'The placement coordinator')}
        {field('action','What should they do?', 'review timetable conflicts')}
        {field('method','How?', 'comparing placement schedules')}
        {field('timing','When?', 'before the next teaching block')}
      </div>}
      {!manual && preview.stage==='implicationsToNursingPractice' && <>
        {field('application','What could the nursing team do?', 'review local practice routines')}
        {field('limit','Feasibility or limit', 'State what was not measured.')}
      </>}
      {!manual && preview.stage==='conclusions' &&
        field('interpretation','What does this mean for the objective?', 'Limit your conclusion to the sample.')}
      {manual && preview.stage === 'discussionOfFindings' && (preview.notes.length ?
        <details>
          <summary className="cursor-pointer py-2 font-medium">Literature notes to verify ({preview.notes.length})</summary>
          {preview.notes.map((note, i) => <blockquote key={i} className="my-2 border-l-2 pl-3">
            <p>{note.finding}</p>
            <footer className="text-muted-foreground">{note.reference} {note.location}</footer>
          </blockquote>)}
        </details> : <p>No matching source note with a specific location. Check the original study before citing it.</p>)}
      {manual && preview.prompt && <label className="block space-y-2">
        <span>{preview.prompt}</span>
        <textarea rows={4} disabled={disabled} value={answer} onChange={event => setAnswer(event.target.value)}
          className="block w-full rounded-md border bg-background p-2 text-base" />
      </label>}
      {manual && answer.trim() && !text && <p role="alert">Use plain text without tags or unfinished placeholders.</p>}
      {text && <div className="space-y-1">
        <strong>Draft preview</strong>
        <p className="whitespace-pre-line">{text}</p>
      </div>}
      {issues.map(issue=><p key={issue} role="alert" className="text-amber-900">{issue}</p>)}
      {duplicate ? <p role="status">This passage has been added to the draft.</p> :
        <Button type="button" variant="outline" disabled={disabled || !text}
          onClick={() => { if (text && !disabled && !duplicate) { append(text); setAdded(text); } }}>
          Append to draft
        </Button>}
    </>}
  </div>;
}

export default function ResearchSynthesis({ chapters, section, component, disabled, append }: Props) {
  const [started, setStarted] = useState(false);
  const [objective, select] = useState(0);
  if (!synthesisStage(section, component)) return null;
  const previews = started ? synthesisPreviews(chapters, section, component) : [];
  const objectives = started ? reviewObjectives(chapters) : [];
  const active = objectives[objective-1] ? objective : 0;
  const visible = previews.filter(p=>!active || p.number===active);
  const available=visible.filter(p=>!p.blocked&&!existingPassage(p));
  const remaining = component==='objectiveFindings'
    ? visible.map(p=>guidedDraft(p)).filter((s,i)=>s && !alreadyAppended(visible[i],s)) : [];
  return <details className="min-w-0 max-w-full text-sm [overflow-wrap:anywhere]"
    onToggle={event => { if (event.currentTarget.open) setStarted(true); }}>
    <summary className="cursor-pointer font-medium text-primary">Draft from analysed responses</summary>
    {started && <div className="divide-y">
      {!!previews.length && <div className="space-y-2 py-3">
        <label className="block font-medium">Review by objective
          <select className="mt-1 block min-h-11 w-full rounded-md border bg-background px-2 text-base"
            value={active} onChange={e=>select(Number(e.target.value))}>
            <option value={0}>All objectives</option>
            {objectives.map((_,i)=><option key={i} value={i+1}>Objective {i+1}</option>)}
          </select>
        </label>
        {objectives.map((o,i)=>{
          if(active && active!==i+1)return null;
          const items=visible.filter(p=>p.number===i+1);
          const included=items.filter(p=>p.supported && (component==='objectiveFindings'||existingPassage(p)==='present')).length;
          return <p key={i}><strong>Objective {i+1}: </strong>{items.length
            ? included+' of '+items.length+' measures have draft passages'
            : 'No reviewed measures. Check the objective links or write up manual evidence separately.'}</p>;
        })}
      </div>}
      {managedWriting&&!!available.length&&<ObjectiveWriting key={JSON.stringify([component,available.map(p=>[p.code,p.objective,p.finding]),chapters.chapter2?.body,chapters.references?.content])}
        items={available} chapters={chapters} disabled={disabled} append={append}/>}
      {remaining.length>1 && <Button type="button" variant="outline" disabled={disabled}
        onClick={()=>append(remaining.join('\n'))}>Append {remaining.length} new summaries</Button>}
      {!previews.length && <p role="status" className="py-2">No current results. Check the objectives and analyse the responses in Chapter Four.</p>}
      {previews.map(preview => <div hidden={!!active && preview.number!==active}
        key={JSON.stringify([preview.stage, preview.code, preview.title, preview.objective, preview.summary, preview.notes, preview.notes.map((_,i)=>noteCitation(preview,i))])}>
        <Measure preview={preview} disabled={disabled} append={append} /></div>)}
    </div>}
  </details>;
}
