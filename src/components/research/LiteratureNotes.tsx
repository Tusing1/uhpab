import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { noteStatus } from '@/lib/literatureNotes';
import type { ChapterSource } from '@/lib/chapterWorkspace';
import { blankFinding, blankGroup, objectiveKey, sourceLabel, storeGroup, usableStudies, type Finding, type ReviewGroup } from '@/lib/literatureNotes';

type Props = {
  objectives: string[];
  sources: ChapterSource[];
  groups: ReviewGroup[];
  onChange: (groups: ReviewGroup[]) => void;
  onSources: () => void;
  onObjectives: () => void;
  disabled: boolean;
};

const selectStyle = 'mt-1 block min-h-11 w-full min-w-0 max-w-full rounded-md border bg-background px-2 text-base sm:text-sm';

export default function LiteratureNotes({objectives, sources, groups, onChange, onSources, onObjectives, disabled}: Props) {
  const [selected, setSelected] = useState('');
  const [move, setMove] = useState<{from:string; to:string} | null>(null);
  const [removing,setRemoving] = useState<number | null>(null);
  const panel = useRef<HTMLDetailsElement>(null);
  const focusNext = useRef<string | null>(null);
  useEffect(() => {
    const selector = focusNext.current;
    if (!selector) return;
    focusNext.current = null;
    panel.current?.querySelector<HTMLElement>(selector)?.focus();
  });
  const keys = objectives.map(objectiveKey);
  const earlier = groups.filter(g => !keys.includes(objectiveKey(g.objective)));
  const choices = [...objectives, ...earlier.map(g => g.objective)];
  const index = Math.max(0, choices.findIndex(text => objectiveKey(text) === selected));
  const objective = choices[index] || '';
  const old = index >= objectives.length;
  const group = groups.find(g => objectiveKey(g.objective) === objectiveKey(objective)) || blankGroup(objective);
  const update = (patch: Partial<ReviewGroup>) => onChange(storeGroup(groups,objective,{...group,...patch}));
  const edit = (at: number, patch: Partial<Finding>) => update({findings: group.findings.map((row,i) => i === at ? {...row,...patch} : row)});
  const count = usableStudies(group,sources);
  const target = old && move?.from === objective && objectives.includes(move.to) ? move.to : '';
  const existing = groups.find(g => objectiveKey(g.objective) === objectiveKey(target));
  function choose(text:string) {
    setSelected(objectiveKey(text));
    setMove(null);
    setRemoving(null);
  }
  const ordered = [...sources].sort((a,b) => Number(b.intendedUse === 'objective' + (index+1)) - Number(a.intendedUse === 'objective' + (index+1)));
  return <details ref={panel} className="min-w-0 [&_select]:scroll-my-40 [&_button]:scroll-my-40 [&_input]:scroll-my-40 [&_textarea]:scroll-my-40 max-w-full text-sm [overflow-wrap:anywhere]">
    <summary className="cursor-pointer font-medium text-primary">Compare studies by objective{earlier.length > 0 && ' · Earlier notes: '+earlier.length}</summary>
    <fieldset disabled={disabled} className="min-w-0 space-y-3 border-l-2 border-primary/40 pl-3">
      <p className="text-muted-foreground">Use Save project to keep these notes. They stay out of your manuscript.</p>
      {!objectives.length && <div><p>Start with your specific objectives in Chapter One.</p>
        <Button type="button" variant="link" className="px-0" onClick={onObjectives}>Open specific objectives</Button></div>}
      {new Set(keys).size < keys.length && <p role="alert">Repeated objectives share notes. Give each one a distinct focus in Chapter One.</p>}
      {!!choices.length && <div className="divide-y rounded-md border" role="group" aria-label="Literature notes by objective">
        {choices.map((item,i) => {
          const notes = groups.find(g => objectiveKey(g.objective) === objectiveKey(item));
          return <button type="button" key={i} aria-pressed={i===index} onClick={()=>choose(item)}
            className="grid w-full gap-1 p-3 text-left hover:bg-muted aria-pressed:bg-primary/10 sm:grid-cols-[1fr_auto]">
            <span><strong>{i<objectives.length ? 'Objective '+(i+1) : 'Earlier objective '+(i-objectives.length+1)}</strong> · {item}</span>
            <span className="text-xs font-medium">{noteStatus(notes,sources)}</span>
          </button>;
        })}
      </div>}
      {objective && <>
        <p data-objectives tabIndex={-1} className="font-medium">{objective}</p>
        {old && !!objectives.length && <label className="block">Move these notes to a revised objective
          <select className={selectStyle} value={target} onChange={e=>setMove({from:objective,to:e.target.value})}>
            <option value="">Keep with earlier objective</option>
            {objectives.map((item,i)=><option key={i} value={item} disabled={keys.indexOf(keys[i])!==keys.lastIndexOf(keys[i])}>{i+1}. {item}</option>)}
          </select>
        </label>}
        {target && <div className="space-y-2 rounded-md border p-3">
          <p role="status">Move to: <strong>{target}</strong>. Findings after move: {existing?.findings.length || 0} existing + {group.findings.length} earlier. Comparisons and gaps will be kept together. Chapter text stays unchanged.</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={()=>{
              focusNext.current='[data-objectives]';
              update({objective:target});
              choose(target);
            }}>Confirm move</Button>
            <Button type="button" variant="outline" onClick={()=>setMove(null)}>Cancel</Button>
          </div>
        </div>}
        {group.findings.map((row,i)=>{
          const source = sources.find(s=>s.id===row.sourceId);
          return <fieldset key={i} className="min-w-0 space-y-2 border-t py-2">
            <legend className="pr-2 font-medium">Finding {i+1}</legend>
            {row.sourceId && !source && <p role="alert">Source removed. Check the original before relinking this finding. {row.sourceLabel}</p>}
            <label className="block">Saved source
              <select data-source={i} className={selectStyle} value={source?.id || ''} onChange={e=>{
                const next=sources.find(s=>s.id===e.target.value);
                if (!next || next.id === row.sourceId) return;
                if (row.sourceId && (row.finding || row.location) && !window.confirm('Change the source? Check that the finding and location match the new study.')) return;
                edit(i,{sourceId:next.id,sourceLabel:sourceLabel(next)});
              }}>
                <option value="" disabled>Choose a source you read</option>
                {ordered.map(s=><option key={s.id} value={s.id}>{sourceLabel(s)}</option>)}
              </select>
            </label>
            {source && <details><summary className="cursor-pointer text-primary">Check source details</summary>
              <p>{source.apaReference || sourceLabel(source)}</p>{source.url && <p>{source.url}</p>}
              {source.notes && <p>Saved note · {source.notes}</p>}
            </details>}
            <label className="block">Page, table or section<Input className="mt-1" placeholder="e.g. p. 14, Table 2" value={row.location} onChange={e=>edit(i,{location:e.target.value})}/></label>
            <label className="block">Finding in your own words<Textarea className="mt-1" placeholder="Who was studied, where and what did the researchers find?" value={row.finding} onChange={e=>edit(i,{finding:e.target.value})}/></label>
            {removing===i ? <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" data-keep onClick={()=>{focusNext.current='[data-remove="'+i+'"]';setRemoving(null);}}>Keep finding</Button>
              <Button type="button" variant="destructive" onClick={()=>{focusNext.current='[data-objectives]';update({findings:group.findings.filter((_,j)=>j!==i)});setRemoving(null);}}>Remove finding {i+1}</Button>
            </div> : <Button type="button" variant="link" className="px-0 text-muted-foreground" data-remove={i} onClick={()=>{focusNext.current='[data-keep]';setRemoving(i);}}>Remove this finding</Button>}
          </fieldset>;
        })}
        <div className="flex flex-wrap gap-2">
          {!!sources.length && <Button type="button" variant="outline" onClick={()=>{focusNext.current='[data-source="'+group.findings.length+'"]';setRemoving(null);update({findings:[...group.findings,blankFinding()]});}}>{group.findings.length ? 'Add another finding' : 'Add a finding'}</Button>}
          <Button type="button" variant="link" onClick={onSources}>{sources.length ? 'Manage sources' : 'Add a source in Sources'}</Button>
        </div>
        {!!group.findings.length && <p role="status" className="text-muted-foreground">{count === 0 ? 'Choose a source and record the location and finding.' : count === 1 ? 'One source recorded. Add another study to compare findings.' : count + ' distinct source entries with findings and locations.'}</p>}
        {(count >= 2 || group.comparison || group.gap) && <>
          <label className="block">Where do the studies agree or differ?<Textarea className="mt-1" value={group.comparison} onChange={e=>update({comparison:e.target.value})} placeholder="Compare the findings. Could the populations or methods explain the difference?"/></label>
          <label className="block">What remains unanswered for your study?<Textarea className="mt-1" value={group.gap} onChange={e=>update({gap:e.target.value})} placeholder="Explain what these studies leave unclear about your population or setting."/></label>
          <p className="text-muted-foreground">Use this comparison in your literature review. Cite each study and check its full reference.</p>
        </>}
      </>}
    </fieldset>
  </details>;
}
