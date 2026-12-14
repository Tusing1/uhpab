import {useState} from 'react';
import {annualComparison} from '@/lib/annualComparison';
import {Button} from '@/components/ui/button';

export function AnnualSeries({saved,onSave,disabled}:{saved?:string;onSave:(s:string)=>void;disabled:boolean}){
  const [value,setValue]=useState(saved||'');
  let result, error='';
  try{result=annualComparison(value)}catch(e){error=(e as Error).message}
  return <details className="my-3 min-w-0 text-sm">
    <summary className="cursor-pointer py-3 font-semibold">Compare two annual percentages</summary>
    <label>Year and two measures (CSV or spreadsheet rows)
      <textarea className="mt-2 w-full rounded border p-2" rows={6} value={value} disabled={disabled} onChange={e=>setValue(e.target.value)} placeholder="Year,First dose,Third dose"/>
    </label>
    {value && error && <p role="alert">{error}</p>}
    {result && <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr><th>Year</th><th>{result.names[0]} %</th><th>{result.names[1]} %</th><th>Gap (points)</th></tr></thead>
      <tbody>{result.rows.map(r=><tr key={r.year}><td>{r.year}</td><td>{r.a}</td><td>{r.b}</td><td>{r.gap}</td></tr>)}</tbody></table></div>}
    <p className="my-2">Gap = first minus second. Include the source, denominator and release date in your findings.</p>
    <Button disabled={disabled||!result||value===saved} onClick={()=>onSave(value)}>{saved===value && value?'Added to draft':'Apply table and line graph'}</Button>
    {saved && <Button variant="outline" disabled={disabled} onClick={()=>{onSave('');setValue('')}}>Remove comparison from draft</Button>}
  </details>
}
