// Generic vendor-catalogue import helpers. No vendor-specific code lives here: everything comes from the input folder.
// Used by scripts/vendors/import.mjs and by the unit tests.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

export const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SLUG_RE = /^_?[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const PAGE_RE = /^p-(\d{3})\.jpg$/;
export const pageName = (n) => `p-${String(n).padStart(3, '0')}.jpg`;
export const TITLES_CSV = 'probity-titles-review.csv';
/** Thresholds below Cloudflare Workers static-asset limits (20,000 files Free / 100,000 Paid, 25 MiB per file). */
export const LIMITS = { files: 15_000, fileBytes: 20 * 1024 * 1024, copyTotalBytes: 400 * 1024 * 1024 };

// ---------------------------------------------------------------- CSV

/** RFC 4180 CSV → array of objects keyed by header. Handles a BOM, quotes, "" escapes and CRLF. */
export function parseCsv(text) {
  const src = text.replace(/^﻿/, '');
  const rows = [];
  let row = [];
  let field = '';
  let q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  const [header = [], ...body] = rows.filter((r) => r.some((x) => x.trim() !== ''));
  const keys = header.map((h) => h.trim());
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? '').trim()])));
}

// ---------------------------------------------------------------- JPEG

/** Pixel size from a JPEG's SOF marker (baseline, progressive, …). Returns null if not a JPEG. */
export function jpegSize(buf) {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) {
      i++;
      continue;
    }
    const marker = buf[i + 1];
    if (marker === 0xff) {
      i++;
      continue;
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    const len = buf.readUInt16BE(i + 2);
    const isSof = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isSof) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  return null;
}

// ---------------------------------------------------------------- input

const listJpgs = (dir) =>
  fs.existsSync(dir)
    ? fs.readdirSync(dir).filter((f) => PAGE_RE.test(f) && fs.statSync(path.join(dir, f)).isFile())
    : [];

/**
 * Reads <input>/converted/catalogues.csv (+ optional titles CSV), validates every catalogue folder and returns
 * { rows, errors, warnings }. Nothing on disk is changed.
 * titleClash: 'fail' (default) or 'csv' — for catalogues whose SuggestedTitle clashes, fall back to the CSV Title.
 */
export function readInput(inputDir, { titleClash = 'fail' } = {}) {
  const errors = [];
  const warnings = [];
  const flagged = [];
  const convDir = path.join(inputDir, 'converted');
  const csvPath = path.join(convDir, 'catalogues.csv');
  if (!fs.existsSync(csvPath)) return { rows: [], errors: [`missing ${csvPath}`], warnings, flagged };
  const csv = parseCsv(fs.readFileSync(csvPath, 'utf8'));
  const titlesPath = path.join(inputDir, TITLES_CSV);
  const suggested = new Map();
  if (fs.existsSync(titlesPath))
    for (const r of parseCsv(fs.readFileSync(titlesPath, 'utf8')))
      if (r.Id && r.SuggestedTitle) suggested.set(r.Id, r.SuggestedTitle);

  const seen = new Set();
  const rows = [];
  csv.forEach((r, i) => {
    const line = i + 2;
    const id = r.Id ?? '';
    const where = `catalogues.csv line ${line} (${id || 'no id'})`;
    if (!ID_RE.test(id)) errors.push(`${where}: id is not URL-safe (lowercase letters, digits, hyphens)`);
    if (seen.has(id)) errors.push(`${where}: duplicate id`);
    seen.add(id);
    const pages = Number(r.Pages);
    if (!Number.isInteger(pages) || pages < 1)
      errors.push(`${where}: Pages must be a positive integer, got "${r.Pages}"`);
    const dir = path.join(convDir, id);
    if (!id || !fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
      errors.push(`${where}: folder converted/${id}/ not found`);
      return;
    }
    const files = [];
    let bytes = 0;
    // Only the full-quality pages are used. A thumbs/ folder in the input (older exports) is ignored.
    const present = new Set(listJpgs(dir));
    const missing = [];
    for (let n = 1; n <= (Number.isInteger(pages) ? pages : 0); n++) {
      const f = pageName(n);
      if (!present.has(f)) missing.push(f);
      else {
        const st = fs.statSync(path.join(dir, f));
        if (st.size === 0) errors.push(`${where}: ${f} is zero bytes`);
        if (st.size > LIMITS.fileBytes) warnings.push(`${where}: ${f} is over 20 MB`);
        bytes += st.size;
        files.push(f);
        present.delete(f);
      }
    }
    if (missing.length)
      errors.push(
        `${where}: missing pages ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? ` (+${missing.length - 5})` : ''}`,
      );
    if (present.size)
      errors.push(`${where}: pages beyond Pages=${r.Pages}: ${[...present].sort().slice(0, 5).join(', ')}`);
    const url = (r.DownloadLink ?? '').trim();
    let downloadUrl = '';
    if (/^https:\/\/\S+$/.test(url)) downloadUrl = url;
    else {
      flagged.push(id);
      warnings.push(`${where}: DownloadLink is not a non-empty https URL — downloadUrl left empty`);
    }
    let size = null;
    const first = path.join(dir, pageName(1));
    if (fs.existsSync(first)) {
      const fd = fs.openSync(first, 'r');
      const buf = Buffer.alloc(Math.min(fs.fstatSync(fd).size, 256 * 1024));
      fs.readSync(fd, buf, 0, buf.length, 0);
      fs.closeSync(fd);
      size = jpegSize(buf);
      if (!size) errors.push(`${where}: p-001.jpg is not a readable JPEG`);
    }
    rows.push({
      id,
      csvTitle: (r.Title ?? '').trim(),
      title: (suggested.get(id) ?? r.Title ?? '').trim(),
      downloadUrl,
      pages,
      pageWidth: size?.width ?? 0,
      pageHeight: size?.height ?? 0,
      dir,
      files,
      bytes,
    });
  });

  for (const r of rows) if (!r.title) errors.push(`${r.id}: no title (SuggestedTitle and Title are empty)`);
  // Titles must be unique per vendor.
  const clashes = duplicateTitles(rows);
  if (clashes.length && titleClash === 'csv') {
    for (const group of clashes)
      for (const id of group.ids) {
        const r = rows.find((x) => x.id === id);
        warnings.push(`${id}: title "${r.title}" clashes — using catalogues.csv Title "${r.csvTitle}"`);
        r.title = r.csvTitle;
      }
  }
  for (const g of duplicateTitles(rows)) errors.push(`duplicate title "${g.title}": ${g.ids.join(', ')}`);
  return { rows, errors, warnings, flagged };
}

export function duplicateTitles(list) {
  const m = new Map();
  for (const c of list) {
    const k = c.title.trim().toLowerCase();
    m.set(k, [...(m.get(k) ?? []), c]);
  }
  return [...m.values()]
    .filter((g) => g.length > 1)
    .map((g) => ({ title: g[0].title, ids: g.map((c) => c.id) }));
}

// ---------------------------------------------------------------- merge

const byTitle = (a, b) => a.title.localeCompare(b.title, 'en', { sensitivity: 'base', numeric: true });
const isSortedByTitle = (list) => list.every((c, i) => i === 0 || byTitle(list[i - 1], c) <= 0);

export const placeholderVendor = (slug) => ({
  name: slug.replace(/^_/, '').replace(/(^|-)([a-z])/g, (_, s, c) => `${s ? ' ' : ''}${c.toUpperCase()}`),
  partnerType: 'manufacturer',
  featured: false,
  order: 100,
  logo: `TODO: add /vendors/${slug}/logo.png (or .svg) and put its path here`,
  about: 'TODO: short company description supplied by the vendor',
  catalogues: [],
});

/**
 * Merges imported rows into an existing vendor.json (or a new one). Manual edits win: name, logo, about,
 * partnerType, featured, order, every existing title and downloadUrl, and the catalogue order are kept. Page
 * counts and sizes come from the files. Entries missing from the input are kept (reported as removed) unless prune.
 */
export function mergeVendor(existing, rows, { slug, prune = false, defaults = {} } = {}) {
  const base = existing ?? { ...placeholderVendor(slug), ...defaults };
  const report = { added: [], removed: [], changed: [] };
  const incoming = new Map(rows.map((r) => [r.id, r]));
  const next = [];
  for (const c of base.catalogues ?? []) {
    const r = incoming.get(c.id);
    if (!r) {
      report.removed.push(c.id);
      if (!prune) next.push(c);
      continue;
    }
    const updated = {
      id: c.id,
      title: c.title || r.title,
      downloadUrl: c.downloadUrl || r.downloadUrl,
      pages: r.pages,
      pageWidth: r.pageWidth,
      pageHeight: r.pageHeight,
    };
    const diff = ['pages', 'pageWidth', 'pageHeight', 'downloadUrl'].filter((k) => updated[k] !== c[k]);
    if (diff.length) report.changed.push(`${c.id} (${diff.join(', ')})`);
    next.push(updated);
    incoming.delete(c.id);
  }
  const wasSorted = isSortedByTitle(next);
  const added = [...incoming.values()]
    .map((r) => ({
      id: r.id,
      title: r.title,
      downloadUrl: r.downloadUrl,
      pages: r.pages,
      pageWidth: r.pageWidth,
      pageHeight: r.pageHeight,
    }))
    .sort(byTitle);
  report.added = added.map((c) => c.id);
  // Keep alphabetical order if the file was alphabetical; otherwise respect the manual order and append.
  const catalogues = wasSorted ? [...next, ...added].sort(byTitle) : [...next, ...added];
  const { catalogues: _old, ...meta } = base;
  return { vendor: { ...meta, catalogues }, report };
}

// ---------------------------------------------------------------- files

export function gitToplevel(dir) {
  // Use the nearest existing ancestor (the destination may not exist yet).
  while (!fs.existsSync(dir) && path.dirname(dir) !== dir) dir = path.dirname(dir);
  try {
    return fs.realpathSync(
      execFileSync('git', ['-C', dir, 'rev-parse', '--show-toplevel'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim(),
    );
  } catch {
    return null;
  }
}

/** Absolute paths of files under dir that git tracks (empty if dir is not in a work tree). */
export function trackedFiles(dir) {
  const top = gitToplevel(dir);
  if (!top) return new Set();
  const out = execFileSync('git', ['-C', dir, 'ls-files', '-z', '--full-name', '.'], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return new Set(
    out
      .split('\0')
      .filter(Boolean)
      .map((f) => path.join(top, f)),
  );
}

export function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkFiles(p));
    else out.push(p);
  }
  return out;
}

function removeEmptyDirs(dir) {
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return;
  for (const e of fs.readdirSync(dir)) removeEmptyDirs(path.join(dir, e));
  if (fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
}

/**
 * Puts each catalogue's pages into destRoot/<id>/. mode 'copy' or 'move'; a move of git-tracked files
 * inside the destination's repository uses `git mv`, so git records renames and stores no new blobs.
 */
export function placeImages(rows, destRoot, { mode = 'copy', log = () => {} } = {}) {
  const destTop = gitToplevel(destRoot);
  let usedGit = false;
  for (const r of rows) {
    const dest = path.join(destRoot, r.id);
    fs.mkdirSync(dest, { recursive: true });
    // Remove stale pages beyond the new page count (re-imports).
    for (const f of listJpgs(dest)) if (Number(PAGE_RE.exec(f)[1]) > r.pages) fs.rmSync(path.join(dest, f));
    const srcDir = fs.realpathSync(r.dir);
    const tracked = mode === 'move' ? trackedFiles(srcDir) : new Set();
    const srcTop = mode === 'move' ? gitToplevel(r.dir) : null;
    const viaGit =
      mode === 'move' &&
      srcTop &&
      destTop &&
      srcTop === destTop &&
      r.files.every((f) => tracked.has(path.join(srcDir, f)));
    if (viaGit) {
      usedGit = true;
      const srcs = r.files.map((f) => path.join(srcDir, f));
      for (let i = 0; i < srcs.length; i += 200)
        execFileSync('git', ['-C', destTop, 'mv', '-f', ...srcs.slice(i, i + 200), dest]);
    } else {
      for (const f of r.files) {
        const to = path.join(dest, f);
        if (mode === 'move') {
          try {
            fs.renameSync(path.join(r.dir, f), to);
          } catch {
            fs.copyFileSync(path.join(r.dir, f), to);
            fs.rmSync(path.join(r.dir, f));
          }
        } else fs.copyFileSync(path.join(r.dir, f), to);
      }
    }
    log(`  ${r.id}: ${r.files.length} files ${mode === 'move' ? (viaGit ? 'git mv' : 'moved') : 'copied'}`);
  }
  return { usedGit };
}

/**
 * After a successful --move: removes what is left of the input folder (info.csv, catalogues.csv, titles CSV and
 * empty folders) — git rm for tracked files. Unknown leftover files are kept and returned.
 */
export function cleanupInput(dir) {
  const inputDir = fs.realpathSync(dir);
  const known = (f) => {
    const b = path.basename(f);
    return b === 'info.csv' || b === 'catalogues.csv' || b === TITLES_CSV || PAGE_RE.test(b);
  };
  const files = walkFiles(inputDir);
  const unknown = files.filter((f) => !known(f));
  if (unknown.length) return { removed: 0, kept: unknown };
  const tracked = trackedFiles(inputDir);
  const top = gitToplevel(inputDir);
  const viaGit = files.filter((f) => tracked.has(f));
  for (let i = 0; i < viaGit.length; i += 200)
    execFileSync('git', ['-C', top, 'rm', '-q', '-f', ...viaGit.slice(i, i + 200)]);
  for (const f of files) if (fs.existsSync(f)) fs.rmSync(f);
  removeEmptyDirs(inputDir);
  return { removed: files.length, kept: [] };
}

// ---------------------------------------------------------------- index module

/** Writes src/lib/vendors.ts: static imports of every vendors/<slug>/vendor.json (Workers have no fs at runtime). */
export function writeIndex(repoRoot) {
  const vendorsDir = path.join(repoRoot, 'vendors');
  const slugs = fs
    .readdirSync(vendorsDir, { withFileTypes: true })
    .filter(
      (e) =>
        e.isDirectory() &&
        SLUG_RE.test(e.name) &&
        fs.existsSync(path.join(vendorsDir, e.name, 'vendor.json')),
    )
    .map((e) => e.name)
    .sort();
  const ident = (s) => `v_${s.replace(/[^a-z0-9]/g, '_')}`;
  const src = [
    '// GENERATED by scripts/vendors/import.mjs — do not edit. Run `npm run vendor:import <slug> <folder>` to update.',
    '// Cloudflare Workers have no filesystem at runtime, so every vendors/*/vendor.json is a static import.',
    ...slugs.map((s) => `import ${ident(s)} from '../../vendors/${s}/vendor.json';`),
    '',
    'export const rawVendors: { slug: string; data: unknown }[] = [',
    ...slugs.map((s) => `  { slug: '${s}', data: ${ident(s)} },`),
    '];',
    '',
  ].join('\n');
  const out = path.join(repoRoot, 'src', 'lib', 'vendors.ts');
  fs.writeFileSync(out, src);
  return { file: out, slugs };
}

export const mb = (b) => (b / 1024 / 1024).toFixed(1);
