import { unzipSync, strFromU8 } from 'fflate';
import { dataset } from './studyData';

export function workbook(bytes:Uint8Array){
  if(bytes.length>2000000)throw Error('Use an Excel workbook below 2 MB.');
  let expanded=0;
  const files=unzipSync(bytes,{filter:file=>{
    if(!/^xl\/(?:worksheets\/[^/]+\.xml|sharedStrings\.xml|workbook\.xml|styles\.xml)$/.test(file.name))return false;
    expanded+=file.originalSize;
    if(expanded>10000000)throw Error('Workbook expands beyond 10 MB. Export a smaller CSV.');
    return true;
  }});
  const xml=(name:string)=>{
    const text=strFromU8(files[name]);
    if(/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('Export plain values to CSV.');
    const doc=new DOMParser().parseFromString(text,'application/xml');
    if(doc.getElementsByTagName('parsererror').length)throw Error('Invalid workbook XML.');
    return doc;
  };
  const all=(el:Document|Element,tag:string)=>Array.from(el.getElementsByTagNameNS('*',tag));
  const sheets=Object.keys(files).filter(k=>k.startsWith('xl/worksheets/'));
  if(!files['xl/workbook.xml']||sheets.length!==1||all(xml('xl/workbook.xml'),'sheet').length!==1)
    throw Error('Save the response sheet alone as a single-sheet .xlsx or CSV.');
  const strings=files['xl/sharedStrings.xml']?all(xml('xl/sharedStrings.xml'),'si').map(si=>si.textContent||''):[];
  const formats=files['xl/styles.xml']?all(xml('xl/styles.xml'),'cellXfs')[0]:null;
  const styles=formats?all(formats,'xf').map(x=>Number(x.getAttribute('numFmtId'))):[];
  const sheet=xml(sheets[0]);
  if(all(sheet,'col').some(c=>['1','true'].includes(c.getAttribute('hidden')||'')))throw Error('Remove hidden columns before importing.');
  if(all(sheet,'mergeCell').length || all(sheet,'f').length)throw Error('Unmerge cells and paste formulas as values before importing.');
  const grid:string[][]=[];
  for(const r of all(sheet,'row')){
    const row:string[]=[];
    const index=Number(r.getAttribute('r'));
    if(['1','true'].includes(r.getAttribute('hidden')||''))throw Error('Check hidden rows before importing.');
    for(const cell of all(r,'c')){
      const ref=cell.getAttribute('r') || '';
      const letter=ref.match(/^([A-Z]{1,2})\d+$/)?.[1];
      if(!letter)throw Error('Invalid cell reference.');
      const col=[...letter].reduce((a,c)=>26*a+c.charCodeAt(0)-64,0)-1;
      const type=cell.getAttribute('t');
      const value=all(cell,'v')[0]?.textContent || '';
      if(!value&&type!=='inlineStr')continue;
      const fmt=styles[Number(cell.getAttribute('s')||0)]||0;
      if(!['s','str','inlineStr','b','n','',null].includes(type) || ((!type||type==='n')&&fmt>4&&fmt!==49))
        throw Error('Check '+ref+'. Export dates, percentages and formatted values as plain CSV.');
      const raw=type==='inlineStr'?all(cell,'is')[0]?.textContent:type==='s'?strings[Number(value)]:type==='b'?(value==='1'?'TRUE':'FALSE'):value;
      if(col>=80||raw==null||raw.length>500||row[col]!==undefined)throw Error('Check cell '+ref+' or export CSV.');
      row[col]=raw;
    }
    if(!row.length)continue;
    if(index!==grid.length+1||index>5001)throw Error('Keep one continuous range starting at A1, up to 5,000 responses.');
    grid.push(Array.from({length:Math.max(row.length,grid[0]?.length||0)},(_,i)=>row[i]||''));
  }
  return dataset(grid);
}
