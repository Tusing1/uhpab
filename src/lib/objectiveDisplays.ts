import {resultData} from './resultPresentation';

type Display = {
  type:string; objectiveKey:string; number:string; title:string; note?:string;
  rows?: Parameters<typeof resultData>[0]; total?:number; managedBy?:string;
};
type Comparison = { headers:string[]; rows:string[][]; notes:string[] };

// Build a view, not a new register. Never pool denominators or discard a figure.
export function objectiveDisplays(items:Display[], manuscript:string) {
  const combined=new Map<Display,Comparison>();
  const hidden=new Set<Display>();
  const groups=new Map<string,Display[]>();
  for(const item of items) {
    if(!/^objective[1-9]\d*$/.test(item?.objectiveKey) || !['Table','Figure'].includes(item.type)) continue;
    const group=groups.get(item.objectiveKey) ?? [];
    group.push(item);
    groups.set(item.objectiveKey,group);
  }
  for(const group of groups.values()) {
    const tables=group.filter(item=>item.type==='Table');
    if(group.length<=2 || tables.length<2 || group.length-tables.length>1) continue;
    if(tables.some(t=>t.managedBy==='objective-findings-v1' || !t.title || !t.number ||
        !Array.isArray(t.rows) || t.rows.some(r=>typeof r?.label!=='string'))) continue;
    // A citation of an individual table cannot silently become a different cross-reference.
    const narrative=[manuscript,...items.map(i=>i?.note)].join(' ');
    if(/\btables?\s+4\.\d/i.test(narrative)) continue;
    const data=tables.map(t=>resultData(t.rows!));
    const labels=data[0].map(row=>row.label);
    if(labels.length<2 || labels.length>4 || labels.some(label=>label.length>22)) continue;
    const totals=data.map(rows=>rows.reduce((sum,row)=>sum+row.frequency,0));
    if(data.some((rows,i)=>rows.length!==labels.length || rows.some((r,j)=>r.label!==labels[j]) ||
        (tables[i].total!=null && tables[i].total!==totals[i]))) continue;
    combined.set(tables[0],{
      headers:['Measure','Valid n',...labels.map(label=>label+' n (%)')],
      rows:data.map((rows,i)=>[tables[i].title,String(totals[i]),...rows.map(r=>r.frequency+' ('+r.percentage+'%)')]),
      notes:tables.flatMap(t=>t.note && !manuscript.includes(t.note)?[t.note]:[])
    });
    for(const t of tables.slice(1)) hidden.add(t);
  }
  return {combined,hidden,groups};
}
