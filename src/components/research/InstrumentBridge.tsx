import { useState } from 'react';
import { bridgeQuestionError, instrumentBridge } from '@/lib/instrumentBridge';
import { reviewObjectives } from '@/lib/literatureNotes';
import { questionIndex, type Question } from '@/lib/studyData';

type Props = {
  chapters: Record<string, any>;
  title: string;
  type: 'proposal' | 'report';
  disabled: boolean;
  save: (items: Question[]) => void;
};

const field = 'block w-full min-w-0 min-h-11 rounded-md border bg-background p-2 text-base';

function Review({items, existing, objectives, save, disabled}: Pick<Props, 'save' | 'disabled'> & {
  items: Question[]; existing: Question[]; objectives: string[];
}) {
  const [rows, setRows] = useState(() => items.map(q => ({
    ...q, selected: false, numeric: !q.options.length, labels: q.options.join('\n'),
  })));
  const selected: Question[] = [];
  const errors = rows.map(row => {
    if (!row.selected) return '';
    const item = {
      code: row.code.trim(), objective: row.objective, prompt: row.prompt.trim(),
      options: row.numeric ? [] : row.labels.split('\n').map(o => o.trim()).filter(Boolean),
    };
    const error = !row.numeric && !item.options.length ? 'Add at least two answer labels.' :
      bridgeQuestionError(item, [...existing, ...selected], objectives);
    selected.push(item);
    return error;
  });
  const blocked = disabled || !selected.length || errors.some(Boolean) || existing.length + selected.length > 79;

  return <fieldset disabled={disabled} className="min-w-0 space-y-3">
    {rows.map((row, i) => {
      const update = (patch: Partial<typeof row>) =>
        setRows(current => current.map((r, n) => n === i ? {...r, ...patch} : r));
      return <div key={items[i].code} className="space-y-2 border-t py-2">
        <label className="flex items-start gap-2 font-medium">
          <input type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={row.selected}
            onChange={e => update({selected: e.target.checked})} />
          <span>Objective {questionIndex(row, objectives) + 1}: {row.objective}</span>
        </label>
        <div className="grid gap-2 sm:grid-cols-2">
          <label>Column code<input className={field} value={row.code} maxLength={30}
            onChange={e => update({code: e.target.value})} /></label>
          <label>Answer type<select className={field} value={row.numeric ? 'number' : 'single'}
            onChange={e => update({numeric: e.target.value === 'number'})}>
            <option value="single">Single choice</option><option value="number">Numeric measurement</option>
          </select></label>
        </div>
        <label className="block">Question<textarea className={field} maxLength={240} value={row.prompt}
          onChange={e => update({prompt: e.target.value})} /></label>
        {!row.numeric && <label className="block">Answer labels, one per line
          <textarea className={field} rows={Math.min(6, Math.max(2, row.labels.split('\n').length))}
            value={row.labels} maxLength={600} onChange={e => update({labels: e.target.value})} />
        </label>}
        {errors[i] && <p role="alert" className="text-destructive">{errors[i]}</p>}
      </div>;
    })}
    <button type="button" disabled={blocked} className="min-h-11 rounded-md bg-primary px-3 py-2 font-medium text-primary-foreground disabled:opacity-50"
      onClick={() => { if (!blocked) save([...existing, ...selected]); }}>
      Add selected questions ({selected.length})
    </button>
  </fieldset>;
}

export default function InstrumentBridge({chapters, title, type, disabled, save}: Props) {
  const preview = instrumentBridge(chapters, title, type, true);
  const existing: Question[] = chapters._dataQuestions ?? [];
  const objectives = reviewObjectives(chapters);
  return <details className="min-w-0 space-y-2 border-y py-3">
    <summary className="cursor-pointer font-medium">
      {preview.source === 'instrument' ? 'Review saved instrument' : 'Review starter questions'} ({preview.items.length})
    </summary>
    {preview.messages.map(message => <p key={message} className="text-sm">{message}</p>)}
    {!!preview.items.length && <>
      <p>Draft questions, not a validated instrument. Check each measure and answer order against your study before adding it.</p>
      {/* Discard pending selections when the source or destination changes. */}
      <Review key={JSON.stringify([title, type, objectives, existing, preview])} items={preview.items}
        existing={existing} objectives={objectives} disabled={disabled} save={save} />
    </>}
  </details>;
}
