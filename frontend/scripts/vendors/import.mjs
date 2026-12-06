#!/usr/bin/env node
// npm run vendor:import <slug> <input-folder> [--move] [--title-clash=csv] [--prune] [--dry-run] [--allow-large]
//
// <input-folder> holds converted/catalogues.csv, converted/<id>/p-NNN.jpg (a thumbs/ folder is ignored), and optionally
// probity-titles-review.csv (SuggestedTitle per Id). It can be anywhere: absolute or relative, inside or outside
// the repo, Windows paths included. Images go to public/vendors/<slug>/<id>/, metadata to vendors/<slug>/vendor.json,
// and src/lib/vendors.ts is regenerated. Nothing is changed until every catalogue validates.
//
//   --move             move instead of copy (git mv when the input is tracked here, so no new blobs enter git);
//                      afterwards the leftover input files are removed (git rm when tracked)
//   --title-clash=csv  when two SuggestedTitles collide, use catalogues.csv Title for those catalogues
//   --prune            drop vendor.json entries that are no longer in the input (default: keep and report)
//   --dry-run          validate and report only
//   --allow-large      copy even when the vendor images would exceed 400 MB
//   --index-only       just regenerate src/lib/vendors.ts
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LIMITS,
  SLUG_RE,
  cleanupInput,
  mb,
  mergeVendor,
  placeImages,
  readInput,
  walkFiles,
  writeIndex,
} from './lib.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const flags = new Set(argv.filter((a) => a.startsWith('--')).map((a) => a.split('=')[0]));
const flagValue = (name) => argv.find((a) => a.startsWith(`${name}=`))?.split('=')[1];
const [slug, inputArg] = argv.filter((a) => !a.startsWith('--'));

const fail = (msg, code = 1) => {
  console.error(`\n✖ ${msg}`);
  process.exit(code);
};

async function format(files) {
  try {
    const prettier = await import('prettier');
    for (const f of files) {
      const options = (await prettier.resolveConfig(f)) ?? {};
      fs.writeFileSync(f, await prettier.format(fs.readFileSync(f, 'utf8'), { ...options, filepath: f }));
    }
  } catch {
    /* prettier is optional for the script */
  }
}

if (flags.has('--index-only')) {
  const { file, slugs } = writeIndex(repoRoot);
  await format([file]);
  console.log(`index: ${path.relative(repoRoot, file)} (${slugs.join(', ')})`);
  process.exit(0);
}

if (!slug || !inputArg)
  fail('usage: npm run vendor:import <slug> <input-folder> [--move] [--title-clash=csv] [--dry-run]');
if (!SLUG_RE.test(slug)) fail(`slug "${slug}" must be lowercase letters, digits and hyphens`);
// Accept Windows paths typed on POSIX shells (C:\x\y) by normalising separators; path.resolve handles the rest.
const inputDir = path.resolve(
  process.cwd(),
  process.platform === 'win32' ? inputArg : inputArg.replace(/\\/g, '/'),
);
if (!fs.existsSync(path.join(inputDir, 'converted')))
  fail(
    `${inputDir} has no converted/ folder (expected converted/catalogues.csv and one folder per catalogue)`,
  );

const mode = flags.has('--move') ? 'move' : 'copy';
const titleClash = flagValue('--title-clash') === 'csv' ? 'csv' : 'fail';
console.log(`Vendor "${slug}" from ${inputDir} (${mode}${flags.has('--dry-run') ? ', dry run' : ''})`);

// 1. Validate everything first.
const { rows, errors, warnings, flagged } = readInput(inputDir, { titleClash });
for (const w of warnings) console.warn(`  ⚠ ${w}`);
if (errors.length) {
  for (const e of errors) console.error(`  ✖ ${e}`);
  fail(`${errors.length} validation error(s) — nothing was changed.`);
}

const vendorDir = path.join(repoRoot, 'vendors', slug);
const vendorFile = path.join(vendorDir, 'vendor.json');
const existing = fs.existsSync(vendorFile) ? JSON.parse(fs.readFileSync(vendorFile, 'utf8')) : null;
const { vendor, report } = mergeVendor(existing, rows, { slug, prune: flags.has('--prune') });
const titleClashes = (() => {
  const seen = new Map();
  return vendor.catalogues.filter((c) => {
    const k = c.title.trim().toLowerCase();
    const dup = seen.has(k);
    seen.set(k, true);
    return dup;
  });
})();
if (titleClashes.length)
  fail(`merged vendor.json would have duplicate titles: ${titleClashes.map((c) => c.id).join(', ')}`);

// 2. Size report.
const destRoot = path.join(repoRoot, 'public', 'vendors', slug);
const importBytes = rows.reduce((s, r) => s + r.bytes, 0);
const importFiles = rows.reduce((s, r) => s + r.files.length, 0);
const totalPages = rows.reduce((s, r) => s + r.pages, 0);
console.log('\nPer catalogue (pages · files · MB):');
for (const r of [...rows].sort((a, b) => b.bytes - a.bytes))
  console.log(
    `  ${r.id.padEnd(44)} ${String(r.pages).padStart(4)} · ${String(r.files.length).padStart(4)} · ${mb(r.bytes).padStart(6)}`,
  );
console.log(
  `\nCatalogues: ${rows.length} · pages: ${totalPages} · files: ${importFiles} · size: ${mb(importBytes)} MB`,
);
if (flagged.length) console.log(`Flagged (no valid DownloadLink, Download hidden): ${flagged.join(', ')}`);

const otherVendorBytes = walkFiles(path.join(repoRoot, 'public', 'vendors'))
  .filter((f) => !f.startsWith(destRoot + path.sep))
  .reduce((s, f) => s + fs.statSync(f).size, 0);
if (
  mode === 'copy' &&
  otherVendorBytes + importBytes > LIMITS.copyTotalBytes &&
  !flags.has('--allow-large')
) {
  const largest = [...rows].sort((a, b) => b.bytes - a.bytes).slice(0, 5);
  fail(
    [
      `public/vendors would grow to ${mb(otherVendorBytes + importBytes)} MB (limit 400 MB for committed images). Nothing was copied.`,
      `Largest: ${largest.map((r) => `${r.id} ${mb(r.bytes)} MB`).join(', ')}`,
      'Reduce before committing: re-export pages at a lower JPEG quality (e.g. pdftoppm -jpeg -jpegopt quality=70)',
      'or width (-scale-to-x 1000), or host the images in Cloudflare R2 and point the site at that bucket.',
      'Re-run with --allow-large only if you will not commit these images.',
    ].join('\n  '),
    2,
  );
}

if (flags.has('--dry-run')) {
  console.log(
    `\nDry run: would add ${report.added.length}, change ${report.changed.length}, keep-removed ${report.removed.length}.`,
  );
  process.exit(0);
}

// 3. Place images, write vendor.json, regenerate the index.
placeImages(rows, destRoot, { mode, log: (m) => console.log(m) });
fs.mkdirSync(vendorDir, { recursive: true });
fs.writeFileSync(vendorFile, JSON.stringify(vendor, null, 2) + '\n');
const { file: indexFile } = writeIndex(repoRoot);
await format([vendorFile, indexFile]);

if (mode === 'move') {
  const { removed, kept } = cleanupInput(inputDir);
  if (kept.length) console.warn(`  ⚠ left in the input folder (not recognised): ${kept.join(', ')}`);
  else console.log(`Input folder cleaned (${removed} leftover files removed).`);
}

// 4. Asset limits (the whole of public/ ends up in .open-next/assets).
const publicFiles = walkFiles(path.join(repoRoot, 'public'));
const big = publicFiles.filter((f) => fs.statSync(f).size > LIMITS.fileBytes);
console.log(
  `\npublic/ now holds ${publicFiles.length} files (Cloudflare Workers: 20,000 Free / 100,000 Paid per version, 25 MiB per file).`,
);
if (publicFiles.length > LIMITS.files)
  console.warn(`  ⚠ over ${LIMITS.files} files — check .open-next/assets after npm run cf:build`);
if (big.length)
  console.warn(`  ⚠ files over 20 MB: ${big.map((f) => path.relative(repoRoot, f)).join(', ')}`);
if (mode === 'copy' && otherVendorBytes + importBytes > LIMITS.copyTotalBytes)
  console.warn('  ⚠ vendor images exceed 400 MB — do not commit them (see the reductions above).');

console.log(
  `\nvendor.json: +${report.added.length} new, ${report.changed.length} changed, ${report.removed.length} removed${
    report.removed.length && !flags.has('--prune') ? ' (kept — use --prune to drop)' : ''
  }`,
);
for (const [k, list] of Object.entries(report)) if (list.length) console.log(`  ${k}: ${list.join(', ')}`);
console.log(
  `\n✔ ${path.relative(repoRoot, vendorFile)} · ${path.relative(repoRoot, indexFile)} · public/vendors/${slug}/`,
);
