import React, { useId, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import type { Project } from '../../types';
import { manuscriptSections, manuscriptSectionText, type ManuscriptSection } from '../../lib/researchWorkspace/manuscriptSections';
import { sanitizeChapterHtml } from '../../lib/chapterWorkspace';
import { RichTextEditor } from '../ui/rich-text-editor';
import './manuscript-section-editor.css';

type Props = {
  project: Project;
  savedProject?: Project | null;
  locked: boolean;
  readOnly?: boolean;
  draftEpoch: number;
  navigationLocked?: boolean;
  renderEditor?(input: { text: string; section: ManuscriptSection; locked: boolean; editorKey: string }): React.ReactNode;
  onChange(id: string, text: string): void;
};

export default function ManuscriptSectionEditor({ project, savedProject, locked, readOnly = false, draftEpoch, navigationLocked = false, renderEditor, onChange }: Props) {
  const sections = manuscriptSections(project.type);
  const [selected, setSelected] = useState('chapter1.introduction');
  const fieldId = useId(), headingId = useId();
  const index = Math.max(0, sections.findIndex(item => item.id === selected)), section = sections[index];
  let text = '', savedText: string | undefined, error = '';
  try { text = manuscriptSectionText(project, section.id); }
  catch (failure) { error = failure instanceof Error ? failure.message : 'This section cannot be opened safely.'; }
  try { if (savedProject) savedText = manuscriptSectionText(savedProject, section.id); }
  catch { savedText = undefined; }
  const modified = savedText !== undefined && text !== savedText;
  const groups = [...new Set(sections.map(item => item.chapter))];
  return <section className="manuscript-sections" aria-label="Manuscript sections">
    <div className="manuscript-navigation">
      <div><label htmlFor={fieldId}>Section</label><select id={fieldId} value={section.id} disabled={locked || navigationLocked} onChange={event => setSelected(event.target.value)}>
        {groups.map(chapter => <optgroup key={chapter} label={sections.find(item => item.chapter === chapter)!.chapterTitle}>
          {sections.filter(item => item.chapter === chapter).map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </optgroup>)}
      </select></div>
      <button type="button" aria-label="Previous section" title="Previous section" disabled={locked || navigationLocked || index === 0} onClick={() => setSelected(sections[index - 1].id)}><ArrowLeft size={18} /></button>
      <span>{index + 1} / {sections.length}</span>
      <button type="button" aria-label="Next section" title="Next section" disabled={locked || navigationLocked || index === sections.length - 1} onClick={() => setSelected(sections[index + 1].id)}><ArrowRight size={18} /></button>
    </div>
    <div className="manuscript-heading"><div><p>{section.chapterTitle}</p><h3 id={headingId}>{section.title}</h3></div><span role="status">{error ? 'Section protected' : !savedProject ? 'Read-only saved version' : savedText === undefined ? 'Saved comparison unavailable' : modified ? 'Unsaved changes in this section' : 'Matches saved draft'}</span></div>
    {error ? <p role="alert">{error}</p> : <div aria-labelledby={headingId}>
      {renderEditor ? renderEditor({ text, section, locked: locked || readOnly, editorKey: `${project.id}:${section.id}:${draftEpoch}` }) : <RichTextEditor key={`${project.id}:${section.id}:${draftEpoch}`} value={sanitizeChapterHtml(text)} onChange={html => onChange(section.id, sanitizeChapterHtml(html))} disabled={locked || readOnly} placeholder={`${readOnly ? 'Saved' : 'Write'} ${section.title}`} />}
    </div>}
  </section>;
}
