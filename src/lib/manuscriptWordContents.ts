import { Element, htmlToDOM } from 'html-react-parser';
import renderDom from 'dom-serializer';

/** Keep the TOC field end in its last entry, rather than on a new empty page. */
export function compactWordContentsFields(xml: string): string {
  const nodes = htmlToDOM(xml, { xmlMode: true, lowerCaseTags: false, lowerCaseAttributeNames: false });
  let changed = false;
  const walk = (node: (typeof nodes)[number]) => {
    if (!(node instanceof Element)) return;
    if (node.name === 'w:sdt') {
      const properties = node.children.find(child => child instanceof Element && child.name === 'w:sdtPr');
      const isContents = properties && renderDom(properties, { xmlMode: true }).includes('w:val="Table of Contents"');
      const content = node.children.find(child => child instanceof Element && child.name === 'w:sdtContent');
      if (isContents && content instanceof Element) {
        const paragraphs = content.children.filter((child): child is Element => child instanceof Element && child.name === 'w:p');
        const end = paragraphs.at(-1), previous = paragraphs.at(-2);
        const runs = end?.children.filter((child): child is Element => child instanceof Element) || [];
        const fields = runs[0]?.children.filter((child): child is Element => child instanceof Element) || [];
        if (end && previous && runs.length === 1 && runs[0].name === 'w:r'
          && fields.length === 1 && fields[0].name === 'w:fldChar' && fields[0].attribs['w:fldCharType'] === 'end'
          && renderDom(previous, { xmlMode: true }).includes('<w:t')) {
          const run = runs[0];
          run.parent = previous;
          previous.children.push(run);
          content.children = content.children.filter(child => child !== end);
          changed = true;
        }
      }
    }
    node.children.forEach(walk);
  };
  nodes.forEach(walk);
  return changed ? renderDom(nodes, { xmlMode: true }) : xml;
}
