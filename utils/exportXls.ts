type Cell = string | number;

const esc = (v: Cell) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const downloadXls = (filename: string, headers: string[], rows: Cell[][], totalRow?: Cell[]) => {
  const th = 'background:#1C1A1A;color:#fff;font-weight:bold;border:1px solid #D9D2CA;padding:6px 10px;';
  const td = 'border:1px solid #D9D2CA;padding:5px 10px;';
  const cell = (v: Cell, bold = false) =>
    `<td style="${td}${bold ? 'font-weight:bold;background:#ECE7E0;' : ''}"${typeof v === 'number' ? ' x:num=""' : ''}>${esc(v)}</td>`;
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"/></head><body>
<table><thead><tr>${headers.map(h => `<th style="${th}">${esc(h)}</th>`).join('')}</tr></thead>
<tbody>${rows.map(r => `<tr>${r.map(v => cell(v)).join('')}</tr>`).join('')}${totalRow ? `<tr>${totalRow.map(v => cell(v, true)).join('')}</tr>` : ''}</tbody>
</table></body></html>`;
  const blob = new Blob(['\uFEFF' + html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}_${new Date().toLocaleDateString('en-CA')}.xls`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
};
