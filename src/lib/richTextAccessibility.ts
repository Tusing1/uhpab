export function toolbarFocusTarget(toolbar: HTMLElement, key: string, active: Element | null): HTMLElement | null {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return null;
  const controls = Array.from(toolbar.querySelectorAll<HTMLElement>('button, summary')).filter(control => {
    const closedDetails = control.closest('details:not([open])');
    // Closed details may retain descendant layout boxes while blocking focus.
    if (closedDetails && !(control.tagName === 'SUMMARY' && control.parentElement === closedDetails)) return false;
    return !control.matches(':disabled') && control.getAttribute('aria-disabled') !== 'true' &&
      control.getClientRects().length > 0 && toolbar.ownerDocument.defaultView?.getComputedStyle(control).visibility !== 'hidden';
  });
  if (!controls.length) return null;
  const index = controls.findIndex(control => control === active);
  if (key === 'Home') return controls[0];
  if (key === 'End') return controls[controls.length - 1];
  if (index < 0) return controls[0];
  return controls[(index + (key === 'ArrowRight' ? 1 : -1) + controls.length) % controls.length];
}

export function editableSelection(editor: HTMLElement, selection: Selection | null): Range | null {
  if (!selection?.rangeCount) return null;
  const range = selection.getRangeAt(0);
  return editor.contains(range.commonAncestorContainer) ? range.cloneRange() : null;
}

export function restoreEditableSelection(editor: HTMLElement, range: Range | null) {
  const selection = editor.ownerDocument.getSelection();
  editor.focus();
  if (!selection || !range || !editor.contains(range.commonAncestorContainer)) return;
  selection.removeAllRanges();
  selection.addRange(range);
}

export function editorFormattingState(document: Pick<Document, 'queryCommandState'>) {
  try {
    if (typeof document.queryCommandState === 'function') {
      return { bold: document.queryCommandState('bold'), italic: document.queryCommandState('italic'), underline: document.queryCommandState('underline') };
    }
  } catch { /* Manual writing must remain available if format-state queries fail. */ }
  return { bold: false, italic: false, underline: false };
}
