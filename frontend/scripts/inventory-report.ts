/**
 * Prints coverage of the 213-row screen inventory (docs/inventory/inventory.csv),
 * using the kit's own statuses: Not started, Wireframe, UI design, Review, Approved, In development, QA, Done.
 * Run: npm run inventory
 */
import fs from 'node:fs';

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [],
    cell = '',
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

const [header, ...rows] = parseCsv(fs.readFileSync('docs/inventory/inventory.csv', 'utf8')).filter(
  (r) => r.length > 1,
);
const col = (name: string) => header.indexOf(name);
const byStatus = new Map<string, number>();
const byEnv = new Map<string, Map<string, number>>();
for (const r of rows) {
  const st = r[col('Status')],
    env = r[col('Environment')];
  byStatus.set(st, (byStatus.get(st) ?? 0) + 1);
  if (!byEnv.has(env)) byEnv.set(env, new Map());
  byEnv.get(env)!.set(st, (byEnv.get(env)!.get(st) ?? 0) + 1);
}
console.log(`DigiTiles screen inventory — ${rows.length} rows\n`);
for (const [s, n] of byStatus)
  console.log(`  ${s.padEnd(16)} ${String(n).padStart(3)}  (${Math.round((n / rows.length) * 100)}%)`);
console.log('\nBy environment:');
for (const [env, m] of byEnv)
  console.log(`  ${env.padEnd(30)} ${[...m].map(([s, n]) => `${s}: ${n}`).join(', ')}`);
const open = rows.filter((r) => r[col('Status')] !== 'QA' && r[col('Status')] !== 'Done');
if (open.length) {
  console.log('\nRows not yet in QA:');
  for (const r of open)
    console.log(
      `  ${r[col('ID')]}  ${r[col('Status')].padEnd(15)} ${r[col('Screen / Page')]} — ${r[col('Notes')]}`,
    );
}
