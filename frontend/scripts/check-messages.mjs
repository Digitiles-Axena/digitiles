// Lists translation keys used in src/ (t('a.b'), t.rich('a.b')) that are missing from src/messages/en.json.
// Template keys (t(`a.${x}`)) are reported with their static prefix so they can be checked by hand.
import fs from 'node:fs';
import path from 'node:path';

const en = JSON.parse(fs.readFileSync('src/messages/en.json', 'utf8'));
const has = (k) =>
  k.split('.').reduce((o, p) => (o && typeof o === 'object' ? o[p] : undefined), en) !== undefined;
const files = [];
(function walk(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) {
      if (!/src\/(domain|mocks)$/.test(p)) walk(p);
    } else if (/\.(tsx?|mjs)$/.test(f)) files.push(p);
  }
})('src');
const keys = new Set();
const templates = new Set();
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8');
  for (const m of s.matchAll(/\bt(?:\.rich)?\(\s*'([a-zA-Z0-9_.]+)'/g)) keys.add(m[1]);
  for (const m of s.matchAll(/\bt(?:\.rich)?\(\s*`([^`]+)`/g)) templates.add(m[1]);
  for (const m of s.matchAll(/'(validation\.[a-zA-Z]+)'/g)) keys.add(m[1]);
}
const missing = [...keys].filter((k) => !has(k)).sort();
if (process.argv.includes('--templates')) console.log([...templates].sort().join('\n'));
console.log(missing.join('\n'));
if (missing.length) {
  console.error(`\n${missing.length} missing keys`);
  process.exit(1);
}
console.log('all static keys present');
