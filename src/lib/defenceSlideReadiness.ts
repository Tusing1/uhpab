import type { DefenceSlide } from './defenceSlides';

const markerStart = /\[\[|\[(?:add|insert|enter|provide|replace|verify|citation needed|name the actual|review)\b/gi;
const markerText = /\[\[[^\]\r\n]*(?:\]\])?|\[(?:add|insert|enter|provide|replace|verify|citation needed|name the actual|review)\b[^\]\r\n]*(?:\]|$)/gi;
const standalonePrompt = /^(?:tbd|todo|not (?:provided|assigned|specified|available))\.?$/i;
const prompts = (text: string) => [...text.matchAll(markerStart)].length + (standalonePrompt.test(text.trim()) ? 1 : 0);

function promptOnly(text: string) {
  if (!text.trim() || standalonePrompt.test(text.trim())) return true;
  if (!prompts(text)) return false;
  const remainder = text.replace(markerText, '').replace(/^[^:\r\n]{1,80}:\s*/, '');
  return !remainder.replace(/[\s:;,.\-\u2022]/g, '');
}

export type DefenceSlideReadiness = {
  index: number;
  title: string;
  titlePrompts: number;
  pointPrompts: number;
  visiblePrompts: number;
  notesPrompts: number;
  emptyTitle: boolean;
  emptyPoints: number;
  onlyPromptPoints: boolean;
};

/** Presentation-only diagnostics; never alters a deck, saved facts or export policy. */
export function reviewDefenceSlideReadiness(slides: readonly DefenceSlide[]): DefenceSlideReadiness[] {
  return slides.map((slide, index) => ({
    index, title: slide.title,
    titlePrompts: prompts(slide.title),
    pointPrompts: slide.bullets.reduce((sum, point) => sum + prompts(point), 0),
    visiblePrompts: prompts(slide.title) + slide.bullets.reduce((sum, point) => sum + prompts(point), 0),
    notesPrompts: prompts(slide.notes),
    emptyTitle: !slide.title.trim(),
    emptyPoints: slide.bullets.length ? slide.bullets.filter(point => !point.trim()).length : 1,
    onlyPromptPoints: slide.bullets.length > 0 && slide.bullets.every(promptOnly),
  }));
}
