function periodLines(value: string): string[] | undefined {
  if (/^Stage [1-9]\d?$/.test(value)) return value.split(' ');
  const month = value.match(/^(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?(?:\s+(\d{4}))?$/i);
  if (month) {
    const name = month[1][0].toUpperCase() + month[1].slice(1, 3).toLowerCase();
    return month[2] ? [name, month[2]] : [name];
  }
  const numbered = value.match(/^(week|wk|w|month|mo|m|quarter|q)\s*(\d{1,2})(?:\s+(\d{4}))?$/i);
  if (!numbered) return;
  const unit = numbered[1][0].toUpperCase();
  const label = unit + numbered[2];
  return numbered[3] ? [label, numbered[3]] : [label];
}

export function ganttPeriods(rows: string[][]): string[][] | undefined {
  if (rows.length < 2 || rows[0].length < 2 || !/^(activity|activities|tasks?)$/i.test(rows[0][0])) return;
  if (!rows.slice(1).every(row => row.slice(1).every(value => !value || /^x$/i.test(value)))) return;
  const periods = rows[0].slice(1).map(periodLines);
  if (periods.every((lines): lines is string[] => !!lines)) return periods;
  const ranges=rows[0].slice(1);
  if (ranges.some(value=>/[-–]/.test(value)) && ranges.every(value=>/^\d{1,2}(?:[-–]\d{1,2})?$/.test(value)))
    return ranges.map(value=>[value.replace('-','–')]);
}

// Only transform a dedicated single-answer question grid, never an observation or results table.
export function questionItems(rows:string[][]) {
  if (rows.length<2 || !/^code\|question\|response options$/i.test(rows[0].join('|')))return;
  const items=rows.slice(1).map(([code,question,options])=>({code,question,choices:options?.split(/\s+\/\s+/)}));
  if(items.every(item=>/^[A-Z]+\d+$/i.test(item.code) && item.question?.endsWith('?') &&
    item.choices?.length>=2 && item.choices.length<=12 && item.choices.every(c=>c.trim().length>0 && c.length<100)))return items;
}

// At 12 pt the PDF needs at least 24 pt per year after cell padding.
// Balance wide calendars across panels so there is no one-month tail.
export function ganttPanels(periods: string[][], total = 9026) {
  const count = Math.ceil(periods.length / 8);
  return Array.from({ length: count }, (_, index) => {
    const start = Math.floor(index * periods.length / count);
    const end = Math.floor((index + 1) * periods.length / count);
    const size = end - start;
    const periodWidth = Math.floor(total * (size === 8 ? 0.62 : 0.55) / size);
    const widths = [total - size * periodWidth, ...Array<number>(size).fill(periodWidth)];
    return { start, headers: periods.slice(start, end), widths };
  });
}

/** Give descriptive labels room while keeping short numeric/calendar columns stable. */
export function manuscriptColumnWidths(rows: string[][], total = 9026): number[] {
  const columns = rows[0]?.length || 1;
  const data = rows.slice(1);
  // Reserve space for response labels and percentages, not just the long measure name.
  if (columns>=4 && columns<=6 && rows[0][0]==='Measure' && rows[0][1]==='Valid n') {
    const n=Math.round(total*0.11);
    const choices=rows[0].slice(2).map(label=>{
      const longest=Math.max(...label.split(/\s+/).map(word=>word.length));
      return Math.round(total * (longest>=8 ? 0.17 : 0.145));
    });
    return [total-n-choices.reduce((sum,width)=>sum+width,0),n,...choices];
  }
  const labelLength = Math.max(0,...data.map(row=>(row[0] || '').length));
  if(columns>=4 && columns<=6 && /^(?:code|item|no\.?)$/i.test(rows[0][0]) &&
    /^(?:question|statement)$/i.test(rows[0][1]) && labelLength<=7 &&
    data.some(row=>row[1]?.length>=18) && data.every(row=>row.slice(2).every(v=>v.trim().length<=2))) {
    const code=Math.round(total*0.105);
    const choices=rows[0].slice(2).map(label=>Math.round(total*(label.length>=10?0.18:label.length>=5?0.12:0.09)));
    const question=total-code-choices.reduce((a,b)=>a+b,0);
    if(question>=total*0.32)return [code,question,...choices];
  }
  if(columns>=4 && columns<=8 && data.length && labelLength<=7 &&
      data.some(row=>row[1].length>=18) && rows.every(row=>row.slice(2).every(v=>v.trim().length<=2))){
    const code=Math.round(total*0.12),choice=Math.round(total*0.083);
    return [code,total-code-choice*(columns-2),...Array<number>(columns-2).fill(choice)];
  }
  // A questionnaire needs room for the stem, not three equally wide cells.
  if(columns===3 && data.length && labelLength<=8 && rows[0][0].length<=10 &&
      data.every(row=>row[2].length<=22) && data.some(row=>row[1].length>=24)){
    const code=Math.round(total*0.15), choices=Math.round(total*0.25);
    return [code,total-code-choices,choices];
  }
  const shortValues = data.every(row=>row.slice(1).every(cell=>cell.trim().length<=20));
  const first = columns>=4 && labelLength>=20 && shortValues ? Math.round(total*0.45) : Math.floor(total/columns);
  const rest = Math.floor((total-first)/Math.max(1,columns-1));
  const widths = columns===1 ? [total] : [first,...Array(columns-1).fill(rest)];
  widths[widths.length-1]+=total-widths.reduce((sum,value)=>sum+value,0);
  return widths;
}
