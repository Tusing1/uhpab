import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  alreadyAppended, synthesisPreviews, synthesisStage, synthesisText, type SynthesisPreview,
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
  const [added, setAdded] = useState('');
  const text = synthesisText(preview, answer);
  const duplicate = !!text && (added === text || alreadyAppended(preview, text));
  return <div className="min-w-0 space-y-2 py-3">
    <h4 className="font-semibold">{preview.title}</h4>
    <p>{preview.objective}</p>
    {preview.blocked ? <p role="status" className="text-muted-foreground">{preview.blocked}</p> : <>
      {preview.prompt && <blockquote className="border-l-2 pl-3">
        <strong>Chapter Four</strong>
        <p>{preview.summary}</p>
      </blockquote>}
      {preview.stage === 'discussionOfFindings' && (preview.notes.length ?
        <details>
          <summary className="cursor-pointer py-2 font-medium">Literature notes to verify ({preview.notes.length})</summary>
          {preview.notes.map((note, i) => <blockquote key={i} className="my-2 border-l-2 pl-3">
            <p>{note.finding}</p>
            <footer className="text-muted-foreground">{note.reference} {note.location}</footer>
          </blockquote>)}
        </details> : <p>No matching source note with a specific location. Check the original study before citing it.</p>)}
      {preview.prompt && <label className="block space-y-2">
        <span>{preview.prompt}</span>
        <textarea rows={4} disabled={disabled} value={answer} onChange={event => setAnswer(event.target.value)}
          className="block w-full rounded-md border bg-background p-2 text-base" />
      </label>}
      {answer.trim() && !text && <p role="alert">Use plain text without tags or unfinished placeholders.</p>}
      {text && <div className="space-y-1">
        <strong>Draft preview</strong>
        <p className="whitespace-pre-line">{text}</p>
      </div>}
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
  if (!synthesisStage(section, component)) return null;
  const previews = started ? synthesisPreviews(chapters, section, component) : [];
  const remaining = component==='objectiveFindings'
    ? previews.map(p=>synthesisText(p)).filter((s,i)=>s && !alreadyAppended(previews[i],s)) : [];
  return <details className="min-w-0 max-w-full text-sm [overflow-wrap:anywhere]"
    onToggle={event => { if (event.currentTarget.open) setStarted(true); }}>
    <summary className="cursor-pointer font-medium text-primary">Draft from analysed responses</summary>
    {started && <div className="divide-y">
      {remaining.length>1 && <Button type="button" variant="outline" disabled={disabled}
        onClick={()=>append(remaining.join('\n'))}>Append {remaining.length} new summaries</Button>}
      {!previews.length && <p role="status" className="py-2">No current results. Check the objectives and analyse the responses in Chapter Four.</p>}
      {previews.map(preview => <Measure
        key={JSON.stringify([preview.stage, preview.code, preview.title, preview.objective, preview.summary, preview.notes])}
        preview={preview} disabled={disabled} append={append} />)}
    </div>}
  </details>;
}
