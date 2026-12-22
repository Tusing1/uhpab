// Run against the six downloaded guided-practice copies, never a student's files.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import JSZip from 'jszip';
import {DOMParser} from '@xmldom/xmldom';
import {PDFDocument} from 'pdf-lib';

const folder=process.argv[2];
assert.ok(folder,'Supply the folder containing the three pairs of practice exports.');
const tags=(node,name)=>Array.from(node.getElementsByTagName('w:'+name));
const plain=node=>tags(node,'t').map(t=>t.textContent).join('').trim();

async function readCopy(name,kind){
  const path=join(folder,'Practice - '+name+' - '+kind);
  const archive=await JSZip.loadAsync(await readFile(path+'.docx'),{checkCRC32:true});
  const doc=new DOMParser().parseFromString(await archive.file('word/document.xml').async('string'),'application/xml');
  const anchors=new Set(tags(doc,'bookmarkStart').map(n=>n.getAttribute('w:name')));
  for(const link of tags(doc,'hyperlink')){
    const target=link.getAttribute('w:anchor');
    if(target)assert.ok(anchors.has(target),'Missing destination '+target);
  }
  const paras=tags(doc,'p').filter(p=>p.parentNode.nodeName==='w:body').map(plain);
  const report=kind==='report';
  assert.ok(paras.some(p=>p.startsWith(report?'SIMULATED DATA ONLY':'TRAINING PROPOSAL')));
  assert.equal(paras.filter(p=>p.startsWith('CHAPTER ')).length,report?5:3);
  assert.equal(paras.filter(p=>/^3\.\d+ /.test(p)).length,16);
  const start=paras.indexOf('CHAPTER TWO: LITERATURE REVIEW');
  const end=paras.indexOf('CHAPTER THREE: METHODOLOGY');
  assert.ok(start>=0&&end>start);
  const review=paras.slice(start,end);
  assert.equal(review.filter(p=>/^2\.1\.\d+ /.test(p)).length,2);
  const refs=paras.filter(p=>p.includes('doi.org/'));
  assert.ok(refs.length>0);
  assert.equal(new Set(refs).size,refs.length);
  const tables=tags(doc,'tbl').map(t=>tags(t,'tr').map(r=>tags(r,'tc').map(plain)));
  const tool=tables.find(t=>t[0][1]==='Question');
  assert.deepEqual(tool?.slice(1).map(r=>r[0]),['D1','A1','B1']);
  const pdf=await PDFDocument.load(await readFile(path+'.pdf'));
  for(const page of pdf.getPages())assert.ok(page.node.Contents(),'Empty PDF page');
  console.log(name,kind,refs.length,'DOIs,',pdf.getPageCount(),'PDF pages');
  return {review,refs,tool,results:tables.filter(t=>t[0].join('|')==='Category|Frequency|Percentage')};
}

for(const [name,a,b] of [['Hand hygiene',17,9],['Antenatal care',12,15],['Cervical screening',20,8]]){
  const proposal=await readCopy(name,'proposal');
  const report=await readCopy(name,'report');
  for(const field of ['review','refs','tool'])assert.deepEqual(report[field],proposal[field],name+' changed '+field);
  assert.equal(report.results.length,2);
  report.results.forEach((rows,i)=>{
    const yes=i?b:a,total=i?30:29;
    assert.deepEqual(rows.slice(1).map(([label,n])=>[label,Number(n)]),[['Yes',yes],['No',total-yes],['Total',total]]);
    for(const [,n,percentage] of rows.slice(1)){
      assert.ok(Math.abs(parseFloat(percentage)-100*Number(n)/total)<=0.051);
    }
  });
}
