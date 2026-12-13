import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { DefenceSlideReadiness } from '@/lib/defenceSlideReadiness';

export function DefenceDraftReadiness({ slides, disabled, onEdit }: { slides: DefenceSlideReadiness[]; disabled: boolean; onEdit(index: number, target: 'title' | 'points' | 'notes'): void }) {
  const visible = slides.filter(slide => slide.visiblePrompts > 0);
  const notes = slides.filter(slide => slide.notesPrompts > 0);
  const empty = slides.filter(slide => slide.emptyTitle || slide.emptyPoints);
  const onlyPrompts = slides.filter(slide => slide.onlyPromptPoints);
  const affected = slides.filter(slide => slide.visiblePrompts || slide.notesPrompts || slide.emptyTitle || slide.emptyPoints);
  return <section aria-label="Slide draft readiness" className="min-w-0 space-y-3 border-y py-4">
    <h2 className="text-sm font-semibold">Draft prompt check</h2>
    <p role="status" className="text-sm leading-6">{visible.length
      ? `${visible.length} of ${slides.length} slides contain visible draft prompts.`
      : 'No visible draft prompts detected.'}{notes.length > 0 && ` ${notes.length} ${notes.length === 1 ? 'slide has' : 'slides have'} draft prompts in speaker notes.`}{empty.length > 0 && ` ${empty.length} ${empty.length === 1 ? 'slide has' : 'slides have'} missing titles or points.`}</p>
    {onlyPrompts.length > 0 && <p className="text-sm font-medium text-amber-800 dark:text-amber-300">{onlyPrompts.length} {onlyPrompts.length === 1 ? 'slide has' : 'slides have'} only empty points or detected draft prompts.</p>}
    <p className="text-xs leading-5 text-muted-foreground">Draft downloads remain available when layout and section checks allow them. Source, evidence and academic review are still required.</p>
    {affected.length > 0 && <details className="text-sm"><summary className="cursor-pointer font-medium">Review affected slides ({affected.length})</summary><ul className="mt-2 divide-y">{affected.map(slide => <li key={slide.index} className="flex min-w-0 flex-wrap items-start justify-between gap-3 py-3">
      <div className="min-w-0 flex-1 basis-48"><p className="break-words text-sm font-medium">Slide {slide.index + 1}: {slide.title.trim() || 'Untitled'}</p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">{[
          slide.visiblePrompts ? `${slide.visiblePrompts} visible ${slide.visiblePrompts === 1 ? 'prompt' : 'prompts'}` : '',
          slide.notesPrompts ? `${slide.notesPrompts} ${slide.notesPrompts === 1 ? 'prompt' : 'prompts'} in notes` : '',
          slide.emptyTitle ? 'Title missing' : '',
          slide.emptyPoints ? 'Point content missing' : '',
          slide.onlyPromptPoints ? 'All points are empty or contain only prompts' : '',
        ].filter(Boolean).join(' / ')}</p>
      </div>
      <Button type="button" variant="outline" size="sm" disabled={disabled} className="gap-2" onClick={() => onEdit(slide.index, slide.emptyTitle || slide.titlePrompts && !slide.pointPrompts && !slide.emptyPoints ? 'title' : slide.visiblePrompts || slide.emptyPoints ? 'points' : 'notes')}>Edit slide {slide.index + 1}<ArrowRight size={14} /></Button>
    </li>)}</ul></details>}
  </section>;
}
