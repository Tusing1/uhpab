import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Heading1,
  Heading2,
  IndentDecrease,
  IndentIncrease,
  Italic,
  List,
  ListOrdered,
  MoreHorizontal,
  Pilcrow,
  Table2,
  Underline
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { buildEditorTable } from '@/lib/editorTable';
import { editableSelection, editorFormattingState, restoreEditableSelection, toolbarFocusTarget } from '@/lib/richTextAccessibility';

interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  singleSpaced?: boolean;
  autoFocus?: boolean;
}

export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  value,
  onChange,
  placeholder,
  disabled = false,
  singleSpaced = false,
  autoFocus = false
}) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const formattingRef = useRef<HTMLDetailsElement>(null);
  const selectionRef = useRef<Range | null>(null);
  const lastInputRef = useRef<string | null>(null);
  const [activeTool, setActiveTool] = useState('Bold');
  const [pressed, setPressed] = useState({ bold: false, italic: false, underline: false });
  const tableId = React.useId();
  const [tableOpen, setTableOpen] = useState(false);
  const [tableRows, setTableRows] = useState(4);
  const [tableColumns, setTableColumns] = useState(3);
  const [tableData, setTableData] = useState('');
  const [tableError, setTableError] = useState('');

  const rememberSelection = React.useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const range = editableSelection(editor, editor.ownerDocument.getSelection());
    if (!range) return;
    selectionRef.current = range;
    const next = editorFormattingState(editor.ownerDocument);
    setPressed(previous => Object.keys(next).every(key => next[key] === previous[key]) ? previous : next);
  }, []);

  useEffect(() => {
    document.addEventListener('selectionchange', rememberSelection);
    const mobile = window.matchMedia('(max-width: 639px)');
    const resetToolbar = () => { setActiveTool('Bold'); if (formattingRef.current) formattingRef.current.open = false; };
    mobile.addEventListener('change', resetToolbar);
    return () => { document.removeEventListener('selectionchange', rememberSelection); mobile.removeEventListener('change', resetToolbar); };
  }, [rememberSelection]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || value === lastInputRef.current) return;
    if (editor.innerHTML !== value) {
      editor.innerHTML = value || '';
      lastInputRef.current = null;
      selectionRef.current = null;
    }
  }, [value]);

  useEffect(() => {
    if (autoFocus) editorRef.current?.focus({ preventScroll: true });
  }, [autoFocus]);

  const updateValue = () => {
    if (disabled) return;
    rememberSelection();
    const html = editorRef.current?.innerHTML || '';
    lastInputRef.current = html;
    onChange(html);
  };

  const runCommand = (command: string, commandValue?: string) => {
    if (disabled) return;
    if (!editorRef.current) return;
    restoreEditableSelection(editorRef.current, selectionRef.current);
    document.execCommand(command, false, commandValue);
    updateValue();
  };

  const navigateToolbar = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const target = toolbarFocusTarget(event.currentTarget, event.key, event.currentTarget.ownerDocument.activeElement);
    if (!target) return;
    event.preventDefault();
    setActiveTool(target.getAttribute('aria-label') || 'Bold');
    target.focus();
  };

  const insertTable = () => {
    if (disabled) return;
    rememberSelection();
    setTableError(''); setTableData(''); setTableOpen(true);
  };

  const applyHangingIndent = () => {
    runCommand(
      'insertHTML',
      '<p style="padding-left:0.5in; text-indent:-0.5in; margin:0; line-height:2;">[[Paste APA reference here]]</p>'
    );
  };

  const tools = [
    { label: 'Bold', icon: Bold, action: () => runCommand('bold') },
    { label: 'Italic', icon: Italic, action: () => runCommand('italic') },
    { label: 'Underline', icon: Underline, action: () => runCommand('underline') },
    { label: 'Heading 1', icon: Heading1, action: () => runCommand('formatBlock', 'h1') },
    { label: 'Heading 2', icon: Heading2, action: () => runCommand('formatBlock', 'h2') },
    { label: 'Paragraph', icon: Pilcrow, action: () => runCommand('formatBlock', 'p') },
    { label: 'Align left', icon: AlignLeft, action: () => runCommand('justifyLeft') },
    { label: 'Center', icon: AlignCenter, action: () => runCommand('justifyCenter') },
    { label: 'Align right', icon: AlignRight, action: () => runCommand('justifyRight') },
    { label: 'Bullets', icon: List, action: () => runCommand('insertUnorderedList') },
    { label: 'Numbering', icon: ListOrdered, action: () => runCommand('insertOrderedList') },
    { label: 'Decrease indent', icon: IndentDecrease, action: () => runCommand('outdent') },
    { label: 'Increase indent', icon: IndentIncrease, action: () => runCommand('indent') },
    { label: 'Hanging indent', icon: Pilcrow, action: applyHangingIndent },
    { label: 'Table', icon: Table2, action: insertTable }
  ];

  return (
    <div className="min-w-0 rounded-md border bg-white">
      <Dialog open={tableOpen} onOpenChange={setTableOpen}>
        <DialogContent onCloseAutoFocus={event => { event.preventDefault(); editorRef.current?.focus(); }}>
          <DialogHeader><DialogTitle>Insert table</DialogTitle><DialogDescription>The first row contains column headings.</DialogDescription></DialogHeader>
          <div className="grid grid-cols-2 gap-4">
            <div><Label htmlFor={`${tableId}-rows`}>Rows including header</Label><Input id={`${tableId}-rows`} type="number" min={2} max={50} value={tableRows} disabled={!!tableData.trim() || disabled} onChange={event=>setTableRows(Number(event.target.value))}/></div>
            <div><Label htmlFor={`${tableId}-columns`}>Columns</Label><Input id={`${tableId}-columns`} type="number" min={1} max={8} value={tableColumns} disabled={!!tableData.trim() || disabled} onChange={event=>setTableColumns(Number(event.target.value))}/></div>
          </div>
          <div><Label htmlFor={`${tableId}-data`}>Table data from spreadsheet (optional)</Label><Textarea id={`${tableId}-data`} value={tableData} disabled={disabled} maxLength={30000} onChange={event=>{setTableData(event.target.value);setTableError('');}} className="mt-2 min-h-40 whitespace-pre font-mono text-sm" placeholder="Paste tab-separated rows, beginning with column headings"/></div>
          {tableError && <p role="alert" className="text-sm text-destructive">{tableError}</p>}
          <DialogFooter><Button type="button" variant="outline" onClick={()=>setTableOpen(false)}>Cancel</Button><Button type="button" disabled={disabled} onClick={()=>{try {const html=buildEditorTable(tableRows,tableColumns,tableData);runCommand('insertHTML',html);setTableOpen(false);}catch(error){setTableError(error instanceof Error ? error.message : 'Check the table values.');}}}>Insert table</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <div className="sticky z-10 flex flex-wrap items-center gap-1 border-b bg-white/95 p-1 backdrop-blur sm:p-2" style={{ top: 'var(--editor-toolbar-top, 0px)' }} role="toolbar" aria-label="Text formatting" onKeyDown={navigateToolbar}>
        {tools.map((tool, index) => {
          const Icon = tool.icon;
          return (
            <React.Fragment key={tool.label}>
              {index === 3 || index === 6 || index === 9 ? (
                <Separator orientation="vertical" className="mx-1 hidden h-7 sm:block" />
              ) : null}
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className={cn("h-11 w-11 shrink-0 aria-pressed:bg-primary/10 aria-pressed:text-primary sm:h-8 sm:w-8", index >= 3 && "hidden sm:inline-flex")}
                onMouseDown={(event) => event.preventDefault()}
                onClick={tool.action}
                disabled={disabled}
                title={tool.label}
                aria-label={tool.label}
                aria-pressed={index < 3 ? pressed[tool.label.toLowerCase()] : undefined}
                tabIndex={activeTool === tool.label ? 0 : -1}
                onFocus={() => setActiveTool(tool.label)}
              >
                <Icon className="h-4 w-4" />
              </Button>
            </React.Fragment>
          );
        })}
        <details ref={formattingRef} className="sm:hidden" onKeyDown={event => {
          if (event.key !== 'Escape' || !event.currentTarget.open) return;
          event.preventDefault(); event.stopPropagation();
          event.currentTarget.open = false;
          setActiveTool('More formatting');
          event.currentTarget.querySelector('summary')?.focus();
        }}>
          <summary aria-label="More formatting" title="More formatting" aria-disabled={disabled || undefined} tabIndex={!disabled && activeTool === 'More formatting' ? 0 : -1} onFocus={() => setActiveTool('More formatting')}
            onClick={event => { if (disabled) event.preventDefault(); }} className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-md text-slate-900 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 [&::-webkit-details-marker]:hidden" onMouseDown={event => event.preventDefault()}>
            <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
          </summary>
          <div className="absolute left-0 right-0 top-full z-40 flex max-h-[35dvh] flex-wrap gap-1 overflow-y-auto overscroll-contain rounded-b-md border bg-white p-2 shadow-lg">
            {tools.slice(3).map(tool => {
              const Icon = tool.icon;
              return <Button key={tool.label} type="button" size="icon" variant="ghost" className="h-11 w-11 shrink-0" disabled={disabled} aria-label={tool.label} title={tool.label}
                tabIndex={activeTool === tool.label ? 0 : -1} onFocus={() => setActiveTool(tool.label)}
                onMouseDown={event => event.preventDefault()} onClick={event => { tool.action(); setActiveTool('More formatting'); event.currentTarget.closest('details')?.removeAttribute('open'); }}><Icon className="h-4 w-4" /></Button>;
            })}
          </div>
        </details>
      </div>
      <div
        ref={editorRef}
        contentEditable={!disabled}
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label={placeholder || 'Write content'}
        aria-disabled={disabled || undefined}
        aria-readonly={disabled}
        tabIndex={disabled ? -1 : 0}
        data-placeholder={placeholder}
        onInput={updateValue}
        onBlur={updateValue}
        onKeyUp={rememberSelection}
        onMouseUp={rememberSelection}
        className={cn(
          "prose prose-sm min-h-[320px] max-w-none overflow-x-auto break-words px-1 py-2 text-[12pt] leading-[2] outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:min-h-[620px] [overflow-wrap:anywhere] [&_table]:max-w-full",
          "font-['Times_New_Roman',Times,serif] text-left sm:text-justify [&_h1]:text-[12pt] [&_h2]:text-[12pt] [&_h3]:text-[12pt] [&_h1]:text-left [&_h2]:text-left [&_h3]:text-left",
          "empty:before:pointer-events-none empty:before:text-slate-400 empty:before:content-[attr(data-placeholder)]",
          disabled && "cursor-not-allowed opacity-60"
        )}
        style={{ fontFamily: '"Times New Roman", Times, serif', lineHeight: singleSpaced ? 1 : 2 }}
      />
    </div>
  );
};
