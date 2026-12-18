import {resultData} from './resultPresentation';

type Display = {
  id?:string; tableId?:string; code?:string;
  type:string; objectiveKey:string; number:string; title:string; note?:string;
  rows?: Parameters<typeof resultData>[0]; total?:number; managedBy?:string;
};
type Comparison = { headers:string[]; rows:string[][]; notes:string[] };

// Only omit generated charts which repeat the entire table. Keep originals in the register.
export function objectiveDisplays(items:Display[], manuscript:string, compact=false) {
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
    const charts=group.filter(item=>item.type==='Figure');
    const repeatedCharts=compact && charts.length>0 && charts.every(chart=>
      chart.managedBy==='reviewed-responses-v1' && chart.tableId &&
      tables.some(table=>table.id===chart.tableId && table.managedBy===chart.managedBy &&
        table.title===chart.title && table.note===chart.note && table.total===chart.total &&
        JSON.stringify(table.rows)===JSON.stringify(chart.rows)));
    if(group.length<=2 || tables.length<2 || (charts.length>1 && !repeatedCharts)) continue;
    if(tables.some(t=>t.managedBy==='objective-findings-v1' || !t.title || !t.number ||
        !Array.isArray(t.rows) || t.rows.some(r=>typeof r?.label!=='string'))) continue;
    // A citation of an individual table cannot silently become a different cross-reference.
    const narrative=[manuscript.replace(/Table 4\.1: Socio-demographic characteristics \(n=\d+\)/i,''),...items.map(i=>i?.note)].join(' ');
    if(/\b(?:tables?|fig(?:ure)?s?\.?)\s+4\.\d/i.test(narrative)) continue;
    const data=tables.map(t=>resultData(t.rows!));
    const labels=data[0].map(row=>row.label);
    if(labels.length<2 || labels.length>4 || labels.some(label=>label.length>22)) continue;
    const totals=data.map(rows=>rows.reduce((sum,row)=>sum+row.frequency,0));
    if(data.some((rows,i)=>rows.length!==labels.length || rows.some((r,j)=>r.label!==labels[j]) ||
        (tables[i].total!=null && tables[i].total!==totals[i]))) continue;
    combined.set(tables[0],{
      headers:['Measure','Valid n',...labels.map(label=>label+' n (%)')],
      rows:data.map((rows,i)=>[(tables[i].code ? tables[i].code+': ' : '')+tables[i].title,String(totals[i]),...rows.map(r=>r.frequency+' ('+r.percentage+'%)')]),
      notes:tables.flatMap(t=>{
        if(!t.note || manuscript.includes(t.note))return [];
        if(t.managedBy!=='reviewed-responses-v1' || !t.code)return [t.note];
        const counts=t.note.match(/^Valid responses: (\d+) of (\d+)\. Missing: (\d+)\./);
        if(!counts)return [t.code+': '+t.note];
        const detail=t.note.match(/(?:Skipped by design:|Missing breakdown:).+$/)?.[0];
        if(!detail && counts[3]==='0')return [];
        return [t.code+': '+counts[3]+' missing out of '+counts[2]+'.'+(detail?' '+detail:'')];
      })
    });
    for(const t of tables.slice(1)) hidden.add(t);
    if(repeatedCharts) for(const chart of charts) hidden.add(chart);
  }
  return {combined,hidden,groups};
}
