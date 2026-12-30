import {reviewAcademicWriting} from './academicWritingReview';

// Use the same protected wording rules as the standalone editor. Review
// continuous text so quotation boundaries still work across inline markup.
export async function polishSection(html:string) {
  const doc=new DOMParser().parseFromString(html,'text/html');
  const walker=doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT);
  const spans:Array<{node:Text;start:number;end:number}>=[];
  let source='',block:Element|null=null;
  for(let n=walker.nextNode();n;n=walker.nextNode()){
    const node=n as Text;
    const owner=node.parentElement!;
    const paragraph=owner.closest('p,li,div,blockquote,td,th,h1,h2,h3,h4');
    if(block!==paragraph) source+='\n';
    block=paragraph;
    const start=source.length;
    source+=node.data;
    if(!owner.closest('h1,h2,h3,h4,h5,h6,a,table,blockquote,q,cite,code,pre,script,style,sup,sub,[data-citation]'))
      spans.push({node,start,end:source.length});
  }
  const changes:Array<{before:string;after:string}>=[];
  if(!source.trim())return {html,changes};
  const review=await reviewAcademicWriting(source);
  for(const issue of [...review.issues].reverse()){
    if(issue.replacement===null || issue.category!=='Clarity')continue;
    const span=spans.find(s=>s.start<=issue.start && issue.end<=s.end);
    if(!span)continue;
    const offset=issue.start-span.start;
    span.node.replaceData(offset,issue.before.length,issue.replacement);
    changes.unshift({before:issue.before,after:issue.replacement});
  }
  return {html:changes.length?doc.body.innerHTML:html,changes};
}
