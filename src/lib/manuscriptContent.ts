import { htmlToDOM, Element, Text, type DOMNode } from 'html-react-parser';

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const elements = (nodes: DOMNode[]): Element[] => nodes.filter((node): node is Element => node instanceof Element);
const textOf = (node: DOMNode): string => node instanceof Text ? node.data : node instanceof Element && !['script', 'style', 'iframe', 'object'].includes(node.name) ? node.name === 'br' ? '\n' : node.children.map(n => textOf(n as DOMNode)).join('') : '';
export const manuscriptPlainText = (content = '') => htmlToDOM(content).map(textOf).join(' ').replace(/\s+/g, ' ').trim();
export const sectionBodyTitle = (title: string, section: string, component: string) => section === 'chapter2' && component === 'body' ? title.replace(/Body$/i, 'Literature review') : title;
export type ContentProblem = { code: 'text-diagram' | 'unstructured-table' | 'merged-table' | 'equation-markup'; message: string };
const allowed = new Set(['p', 'h3', 'ol', 'ul', 'li', 'strong', 'em', 'u', 'br', 'table', 'thead', 'tbody', 'tr', 'td', 'th']);
const canonicalTitle = (value: string) => value.replace(/^\s*\d+(?:\.\d+)*\s*/, '').replace(/[():]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

/** Convert only unambiguous Markdown tables. Ambiguous drawings remain visible. */
function pipeTables(content: string) {
  if (/<(?:table|strong|em|b|i|u)\b/i.test(content)) return content;
  const lines = content.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(?:p|div)>/gi, '\n').replace(/<[^>]+>/g, '').split(/\r?\n/);
  let changed = false;
  const output: string[] = [];
  const cells = (line: string) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim());
  for (let i = 0; i < lines.length; i++) {
    const next = lines[i + 1];
    if (lines[i].includes('|') && next?.includes('|') && cells(next).every(cell => /^:?-{3,}:?$/.test(cell))) {
      const header = cells(lines[i]), rows: string[][] = [];
      let end = i + 2;
      while (end < lines.length && lines[end].includes('|') && lines[end].trim()) rows.push(cells(lines[end++]));
      if (header.length > 1 && rows.length && rows.every(row => row.length === header.length)) {
        output.push(`<table><thead><tr>${header.map(cell => `<th>${escape(manuscriptPlainText(cell))}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(cell => `<td>${escape(manuscriptPlainText(cell))}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
        i = end - 1; changed = true; continue;
      }
    }
    if (lines[i].trim()) output.push(`<p>${escape(manuscriptPlainText(lines[i]))}</p>`);
  }
  return changed ? output.join('') : content;
}

export function cleanManuscriptSection(content: string, title: string, section = '', component = '') {
  // Chrome can carry the selection's heading across pasted block content.
  // Unwrap the invalid container without flattening its tables into heading text.
  const prepared = pipeTables(content), nodes = htmlToDOM(prepared).flatMap(node =>
    node instanceof Element && /^h[1-6]$/.test(node.name) &&
    elements(node.children as DOMNode[]).some(child=>/^(p|table|ul|ol|div)$/.test(child.name))
      ? node.children as DOMNode[] : [node]);
  const labels = [title, sectionBodyTitle(title, section, component), ...(component === 'body' ? ['Literature review (body)', 'Literature review'] : []), ...(component === 'sampleSize' ? ['Sample size determination'] : []), ...(component === 'generalObjective' ? ['General objective', 'Purpose of the study'] : [])].map(canonicalTitle).filter(Boolean).sort((a, b) => b.length - a.length);
  const problems: ContentProblem[] = [];
  const removePrefix = (node: Element | Text) => {
    const value = textOf(node as DOMNode);
    const exact = labels.includes(canonicalTitle(value));
    const numbered = value.match(/^\s*(?:#{1,6}\s*)?(\d+(?:\.\d+)+)\s+(.+)$/s);
    let cut = exact ? value.length : 0;
    if (!cut && numbered) {
      for (const label of labels) {
        const pattern = label.split(/\s+/).map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
        const match = numbered[2].match(new RegExp(`^${pattern}(?=\\s|:|[A-Z]|$)\\s*:?\\s*`, 'i'));
        if (match) { cut = value.length - numbered[2].length + match[0].length; break; }
      }
    }
    const trim = (item: DOMNode) => {
      if (!cut) return;
      if (item instanceof Text) { const n = Math.min(cut, item.data.length); item.data = item.data.slice(n); cut -= n; }
      else if (item instanceof Element) item.children.forEach(child => trim(child as DOMNode));
    };
    trim(node as DOMNode);
  };
  // Only remove a matching section prefix, never an entire numbered content line.
  for (const first of nodes) {
    if (!textOf(first).trim()) continue;
    if (first instanceof Element || first instanceof Text) removePrefix(first);
    if (textOf(first).trim()) break;
  }
  const serialize = (node: DOMNode): string => {
    if (node instanceof Text) return escape(node.data);
    if (!(node instanceof Element) || ['script', 'style', 'iframe', 'object'].includes(node.name)) return '';
    if (node.name === 'img') { problems.push({ code: 'text-diagram', message: 'An inline image needs checked attachment handling before export. Its original file/text has not been discarded.' }); return ''; }
    // A pasted prose paragraph can inherit the previous heading in the editor.
    const prose = section==='appendices' && textOf(node).length>160 && /[.!?]\s+[A-Z]/.test(textOf(node));
    const name = ['b', 'strong'].includes(node.name) ? 'strong' : ['i', 'em'].includes(node.name) ? 'em' : /^h[1-6]$/.test(node.name) ? (prose?'p':'h3') : node.name === 'div' && !elements(node.children as DOMNode[]).some(child => ['p','div','table','ol','ul'].includes(child.name)) ? 'p' : node.name;
    const body = node.children.map(item => serialize(item as DOMNode)).join('');
    if (name === 'p' && !textOf(node).replace(/\u00a0/g, ' ').trim()) return '';
    if (!body.trim() && !['br','td','th'].includes(name)) return '';
    if (!allowed.has(name)) return body;
    if (name === 'td' || name === 'th') if (['colspan', 'rowspan'].some(key => node.attribs[key] && node.attribs[key] !== '1')) problems.push({ code: 'merged-table', message: 'Merged table cells need review before export. Use a simple editable table.' });
    const align = node.attribs.style?.match(/(?:^|;)\s*text-align\s*:\s*(left|center|right|justify)\b/i)?.[1];
    const indents = [...(node.attribs.style || '').matchAll(/(?:^|;)\s*(text-indent|padding-left)\s*:\s*(-?[\d.]+(?:pt|px|in|em))\b/gi)].map(match => `${match[1]}:${match[2]}`);
    const breaks = [...(node.attribs.style || '').matchAll(/(?:^|;)\s*(break-inside|break-after)\s*:\s*avoid\s*(?=;|$)/gi)]
      .map(match => match[1].toLowerCase() + ':avoid');
    const styles = [...(align ? [`text-align:${align}`] : []), ...indents, ...breaks].join(';');
    return name === 'br' ? '<br/>' : `<${name}${styles ? ` style="${styles}"` : ''}>${body || '<br/>'}</${name}>`;
  };
  const html = nodes.map(serialize).join('');
  const inspect = (items: DOMNode[], inTable = false) => {
    for (const item of items) {
      if (item instanceof Text && !inTable) {
        if (/\\(?:frac|text|times|approx|cdot)\b|\$\$/.test(item.data)) problems.push({ code: 'equation-markup', message: 'Raw equation markup needs review before export. Use a readable plain-text equation or a checked figure; values and operators have not been guessed.' });
        // A blank beside a consent label is a field, not an ASCII figure.
        const field = section === 'appendices' && component === 'ethicalRequirements'
          && /^\s*_{6,}\s*$/.test(item.data) && item.parent instanceof Element
          && /\b(?:signature|name|date|initials)(?:\s*\(optional\))?\s*:\s*_{6,}/i.test(textOf(item.parent));
        if (field) continue;
        if (/[\u2500-\u257f]|(?:^|\n)\s*[|+_=-]{6,}/m.test(item.data)) problems.push({ code: 'text-diagram', message: 'A text-drawn diagram cannot be exported as a reliable figure. Replace it with a checked image or a real table; its original text has been kept.' });
        else if ((item.data.match(/\|/g) || []).length >= 2) problems.push({ code: 'unstructured-table', message: 'Table-like text has no reliable column structure. Rebuild it as an editable table; no values were removed.' });
      }
      if (item instanceof Element) inspect(item.children as DOMNode[], inTable || item.name === 'table');
    }
  };
  inspect(htmlToDOM(html));
  return { html, changed: html !== content, problems: [...new Map(problems.map(issue => [issue.code, issue])).values()] };
}

export function manuscriptProseMetrics(content: string) {
  const collect = (nodes: DOMNode[]): string => nodes.map(node => {
    if (node instanceof Text) return node.data;
    if (!(node instanceof Element) || ['table', 'script', 'style'].includes(node.name) || /^h[1-6]$/.test(node.name)) return '';
    if (/^(?:Table|Figure|Picture)\s+\d+(?:\.\d+)*\s*[:.]/i.test(textOf(node))) return '';
    return collect(node.children as DOMNode[]) + ' ';
  }).join(' ');
  const text = collect(htmlToDOM(content)).normalize('NFC').replace(/\s+/g, ' ').trim();
  return { words: text ? text.split(/\s+/).length : 0, characters: Array.from(text).length };
}
