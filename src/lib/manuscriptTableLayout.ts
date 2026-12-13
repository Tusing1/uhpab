/** Give descriptive labels room while keeping short numeric/calendar columns stable. */
export function manuscriptColumnWidths(rows: string[][], total = 9026): number[] {
  const columns = rows[0]?.length || 1;
  const data = rows.slice(1);
  const labelLength = Math.max(0,...data.map(row=>(row[0] || '').length));
  const shortValues = data.every(row=>row.slice(1).every(cell=>cell.trim().length<=20));
  const first = columns>=4 && labelLength>=20 && shortValues ? Math.round(total*0.45) : Math.floor(total/columns);
  const rest = Math.floor((total-first)/Math.max(1,columns-1));
  const widths = columns===1 ? [total] : [first,...Array(columns-1).fill(rest)];
  widths[widths.length-1]+=total-widths.reduce((sum,value)=>sum+value,0);
  return widths;
}
