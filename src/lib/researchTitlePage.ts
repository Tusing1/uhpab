import { htmlToDOM, Element, Text, type DOMNode } from 'html-react-parser';

export type ResearchTitlePageBlock = { lines: string[]; bold?: boolean };

/** Read saved cover text, not editor formatting or arbitrary preliminary pages. */
export function savedResearchTitlePageBlocks(type: 'proposal' | 'report', html: string): ResearchTitlePageBlock[] | null {
  const text = (node: DOMNode): string => {
    if (node instanceof Text) return node.data;
    if (!(node instanceof Element)) return '';
    if (['script', 'style', 'iframe', 'object'].includes(node.name)) return '';
    if (node.name === 'br') return '\n';
    const value = node.children.map(child => text(child as DOMNode)).join('');
    return ['p', 'div', 'h1', 'h2', 'h3', 'section'].includes(node.name) ? `\n${value}\n` : value;
  };
  const lines = htmlToDOM(html).map(text).join('').split(/\r?\n/).map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean);
  // Fail closed on legacy mixed pages, including content outside a marked cover.
  if (/supervisor|qualifications|copyright|\u00a9|all rights reserved|declaration|approval|authorization|authorisation|commitment/i.test(lines.join(' '))) return null;
  const by = lines.findIndex(line => /^BY$/i.test(line));
  if (by < 1 || lines.length !== by + 5) return null;
  const [name, identifier, submission, date] = lines.slice(by + 1);
  const statement = new RegExp(`^A RESEARCH ${type} SUBMITTED IN PARTIAL FULFILMENT OF THE REQUIREMENTS FOR THE AWARD OF .+ OF UGANDA HEALTH PROFESSIONS ASSESSMENT BOARD \\(UHPAB\\)$`, 'i');
  if (!statement.test(submission) || !/^(January|February|March|April|May|June|July|August|September|October|November|December) \d{4}$/i.test(date)) return null;
  return [
    { lines: [lines.slice(0, by).join(' ')], bold: true },
    { lines: ['BY', name, identifier] },
    { lines: [submission] },
    { lines: [date] },
  ];
}

export function researchTitlePageBlocks(
  type: 'proposal' | 'report',
  title: string,
  student: { name?: string; htin?: string; studentId?: string; className?: string } = {},
  date = new Date(),
): ResearchTitlePageBlock[] {
  const value = (text: string | undefined, fallback: string) => (text?.trim() || fallback).toUpperCase();
  return [
    { lines: [value(title, '[[Research title]]')], bold: true },
    { lines: ['BY', value(student.name, '[[Candidate name]]'), value(student.htin || student.studentId, '[[HTIN]]')] },
    { lines: [`A RESEARCH ${type.toUpperCase()} SUBMITTED IN PARTIAL FULFILMENT OF THE REQUIREMENTS FOR THE AWARD OF ${value(student.className, '[[Course or programme]]')} OF UGANDA HEALTH PROFESSIONS ASSESSMENT BOARD (UHPAB)`] },
    { lines: [date.toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'Africa/Kampala' }).toUpperCase()] },
  ];
}

export function researchTitlePageHtml(type: 'proposal' | 'report', title: string, student: Parameters<typeof researchTitlePageBlocks>[2]) {
  const escape = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
  return `<div data-research-title-page style="display:flex;flex-direction:column;justify-content:space-between;gap:32px;min-height:820px;text-align:center;color:#000">${researchTitlePageBlocks(type, title, student).map(block => `<p style="margin:0;line-height:2;${block.bold ? 'font-weight:bold;' : ''}">${block.lines.map(escape).join('<br/>')}</p>`).join('')}</div>`;
}
