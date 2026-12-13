const escapeCell = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));

export function buildEditorTable(rows: number, columns: number, data = '') {
  if (data.length > 30000) throw new Error('Use at most 30,000 characters per table.');
  const values = data.trim() ? data.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n').map(line => line.split('\t')) : null;
  const rowCount = values?.length ?? rows;
  const columnCount = values ? Math.max(...values.map(row => row.length)) : columns;
  if (!Number.isInteger(rowCount) || rowCount < 2 || rowCount > 50 || !Number.isInteger(columnCount) || columnCount < 1 || columnCount > 8) throw new Error('Use 2-50 rows including the header, and 1-8 columns.');
  if (values?.some(row => row.length !== columnCount)) throw new Error('Every row must have the same number of tab-separated cells.');
  return `<table style="width:100%;border-collapse:collapse;margin:12px 0;"><thead>${renderRow(0)}</thead><tbody>${Array.from({length:rowCount-1},(_,i)=>renderRow(i+1)).join('')}</tbody></table><p><br/></p>`;

  function renderRow(index: number) {
    const tag = index === 0 ? 'th' : 'td';
    return `<tr>${Array.from({length:columnCount},(_,column)=>`<${tag} style="border:1px solid #000;padding:6px;text-align:left;">${escapeCell(values?.[index]?.[column] ?? (index === 0 ? `Heading ${column + 1}` : '')) || '<br/>'}</${tag}>`).join('')}</tr>`;
  }
}
