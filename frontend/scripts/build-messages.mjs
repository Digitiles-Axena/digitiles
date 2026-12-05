// Builds src/messages/bn.json and en.json from src/messages/source/*.json, where every leaf is [bn, en].
// One source of truth guarantees every key exists in both languages.
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve('src/messages/source');
const bn = {},
  en = {};
const problems = [];
function walk(src, b, e, trail) {
  for (const [k, v] of Object.entries(src)) {
    const t = [...trail, k].join('.');
    if (Array.isArray(v)) {
      if (v.length !== 2 || typeof v[0] !== 'string' || typeof v[1] !== 'string' || !v[0] || !v[1])
        problems.push(t);
      b[k] = v[0];
      e[k] = v[1];
    } else {
      b[k] ??= {};
      e[k] ??= {};
      walk(v, b[k], e[k], [...trail, k]);
    }
  }
}
for (const f of fs
  .readdirSync(dir)
  .filter((x) => x.endsWith('.json'))
  .sort()) {
  walk(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), bn, en, []);
}
if (problems.length) {
  console.error('Bad message entries:', problems);
  process.exit(1);
}
fs.writeFileSync('src/messages/bn.json', JSON.stringify(bn, null, 1) + '\n');
fs.writeFileSync('src/messages/en.json', JSON.stringify(en, null, 1) + '\n');
console.log('messages built');
