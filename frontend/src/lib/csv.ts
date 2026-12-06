/**
 * CSV export with a formula-injection guard: cells starting with = + - @ (or tab/CR) are prefixed
 * with an apostrophe so spreadsheets treat them as text. Cells with commas, quotes or newlines are quoted.
 */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export const toCsv = (rows: unknown[][]) => rows.map((r) => r.map(csvCell).join(',')).join('\n');
