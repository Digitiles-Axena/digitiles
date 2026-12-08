// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';
import { Vendor, isPlaceholder } from '@/contracts/vendor';
import { rawVendors } from '@/lib/vendors';
import { curatedVendors, filterCatalogues, parseVendors, vendorAbout, vendorLogo } from '@/services/vendors';
import {
  cleanupInput,
  jpegSize,
  mergeVendor,
  parseCsv,
  placeImages,
  readInput,
  walkFiles,
} from '../../scripts/vendors/lib.mjs';

// ------------------------------------------------------------------ fixtures

/** Smallest buffer jpegSize() accepts: SOI + SOF0 (with the size) + EOI. */
const fakeJpeg = (w: number, h: number) =>
  Buffer.from([
    0xff,
    0xd8,
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    h >> 8,
    h & 255,
    w >> 8,
    w & 255,
    0x03,
    0,
    0,
    0,
    0,
    0xff,
    0xd9,
  ]);

const tmpDirs: string[] = [];
const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'vendor-test-'));
  tmpDirs.push(d);
  return d;
};
afterEach(() => {
  for (const d of tmpDirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

type Cat = {
  id: string;
  title?: string;
  pages: number;
  /** Adds a legacy thumbs/ folder, which the importer must ignore. */
  legacyThumbs?: boolean;
  link?: string;
  skip?: number[];
  zero?: boolean;
};
function makeInput(cats: Cat[], suggested: Record<string, string> = {}) {
  const dir = tmp();
  const conv = path.join(dir, 'converted');
  fs.mkdirSync(conv, { recursive: true });
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const lines = ['﻿"Id","Title","Pdf","Resolution","DriveId","DownloadLink","Pages"'];
  for (const c of cats) {
    lines.push(
      [
        c.id,
        c.title ?? c.id,
        `${c.id}.pdf`,
        '',
        'x',
        c.link ?? `https://example.com/${c.id}.pdf`,
        String(c.pages),
      ]
        .map(q)
        .join(','),
    );
    const d = path.join(conv, c.id);
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, 'info.csv'), 'x');
    for (let n = 1; n <= c.pages; n++) {
      if (c.skip?.includes(n)) continue;
      const f = `p-${String(n).padStart(3, '0')}.jpg`;
      fs.writeFileSync(path.join(d, f), c.zero && n === 2 ? Buffer.alloc(0) : fakeJpeg(1200, 1700));
    }
    if (c.legacyThumbs) {
      fs.mkdirSync(path.join(d, 'thumbs'), { recursive: true });
      for (let n = 1; n <= c.pages; n++)
        fs.writeFileSync(path.join(d, 'thumbs', `p-${String(n).padStart(3, '0')}.jpg`), fakeJpeg(300, 425));
    }
  }
  fs.writeFileSync(path.join(conv, 'catalogues.csv'), lines.join('\r\n') + '\r\n');
  if (Object.keys(suggested).length)
    fs.writeFileSync(
      path.join(dir, 'probity-titles-review.csv'),
      [
        '"Folder","Path","Id","SuggestedTitle","Note"',
        ...Object.entries(suggested).map(([id, t]) => `"1","x.pdf","${id}","${t}",""`),
      ].join('\n'),
    );
  return dir;
}

// ------------------------------------------------------------------ schema

describe('vendor contract', () => {
  const vendors = parseVendors(rawVendors);
  it('every vendors/*/vendor.json in the generated index is valid', () => {
    expect(vendors.length).toBeGreaterThanOrEqual(2);
    for (const v of vendors) expect(Vendor.safeParse(v).success).toBe(true);
  });
  it('Probity is a featured manufacturer with 46 catalogues and unique titles', () => {
    const p = vendors.find((v) => v.slug === 'probity')!;
    expect(p).toMatchObject({ name: 'Probity', partnerType: 'manufacturer', featured: true, order: 1 });
    expect(p.catalogues).toHaveLength(46);
    expect(new Set(p.catalogues.map((c) => c.title.toLowerCase())).size).toBe(46);
    expect(p.catalogues.reduce((s, c) => s + c.pages, 0)).toBe(2323);
    // The logo is set; the about text is still a hidden placeholder.
    expect(isPlaceholder(p.logo)).toBe(false);
    expect(vendorLogo(p)).toBe('/vendors/probity/logo.png');
    expect(vendorAbout(p, 'en')).toBe('');
  });
  it('rejects bad ids, non-https downloads, empty titles and duplicate titles', () => {
    const base = { name: 'X', partnerType: 'dealer', featured: true, order: 1, logo: '', about: '' };
    const cat = { id: 'a-1', title: 'A', downloadUrl: '', pages: 1, pageWidth: 10, pageHeight: 10 };
    expect(Vendor.safeParse({ ...base, catalogues: [cat] }).success).toBe(true);
    expect(Vendor.safeParse({ ...base, catalogues: [{ ...cat, id: 'A 1' }] }).success).toBe(false);
    expect(
      Vendor.safeParse({ ...base, catalogues: [{ ...cat, downloadUrl: 'http://x.test/a.pdf' }] }).success,
    ).toBe(false);
    expect(Vendor.safeParse({ ...base, catalogues: [{ ...cat, title: ' ' }] }).success).toBe(false);
    expect(Vendor.safeParse({ ...base, catalogues: [cat, { ...cat, id: 'b' }] }).success).toBe(false);
    expect(Vendor.safeParse({ ...base, partnerType: 'bank', catalogues: [] }).success).toBe(false);
  });
});

// ------------------------------------------------------------------ import validation

describe('import validation', () => {
  it('parses quoted CSV with a BOM, CRLF and escaped quotes', () => {
    expect(parseCsv('﻿"A","B"\r\n"x,1","say ""hi"""\r\n')).toEqual([{ A: 'x,1', B: 'say "hi"' }]);
  });
  it('reads pixel size from the JPEG header', () => {
    expect(jpegSize(fakeJpeg(1200, 850))).toEqual({ width: 1200, height: 850 });
    expect(jpegSize(Buffer.from('not a jpeg'))).toBeNull();
  });
  it('accepts a clean folder, uses SuggestedTitle and records page size', () => {
    const dir = makeInput([{ id: 'one', title: 'ONE_raw', pages: 3 }], { one: 'One' });
    const r = readInput(dir);
    expect(r.errors).toEqual([]);
    expect(r.rows[0]).toMatchObject({ id: 'one', title: 'One', pages: 3, pageWidth: 1200, pageHeight: 1700 });
    expect(r.rows[0].files).toEqual(['p-001.jpg', 'p-002.jpg', 'p-003.jpg']);
  });
  it('ignores a legacy thumbs/ folder: only full-quality pages are imported', () => {
    const r = readInput(makeInput([{ id: 'old', pages: 2, legacyThumbs: true }]));
    expect(r.errors).toEqual([]);
    expect(r.rows[0].files).toEqual(['p-001.jpg', 'p-002.jpg']);
    expect(r.rows[0].pageWidth).toBe(1200);
  });
  it('flags page gaps, extra pages, zero-byte files and bad ids', () => {
    const r = readInput(
      makeInput([
        { id: 'gap', pages: 4, skip: [3] },
        { id: 'zero', pages: 3, zero: true },
        { id: 'Bad_Id', pages: 1 },
      ]),
    );
    const all = r.errors.join('\n');
    expect(all).toMatch(/gap.*missing pages p-003\.jpg/);
    expect(all).toMatch(/zero.*zero bytes/);
    expect(all).toMatch(/Bad_Id.*not URL-safe/);
  });
  it('fails on duplicate titles unless the CSV-title fallback resolves them', () => {
    const dir = makeInput(
      [
        { id: 'matt', title: 'Matt', pages: 1 },
        { id: 'probity-matt', title: 'Probity_Matt', pages: 1 },
      ],
      { matt: 'Matt', 'probity-matt': 'Matt' },
    );
    expect(readInput(dir).errors.join()).toMatch(/duplicate title "Matt"/);
    const ok = readInput(dir, { titleClash: 'csv' });
    expect(ok.errors).toEqual([]);
    expect(ok.rows.map((r) => r.title)).toEqual(['Matt', 'Probity_Matt']);
  });
  it('flags a missing or non-https DownloadLink and leaves downloadUrl empty', () => {
    const r = readInput(
      makeInput([
        { id: 'a', pages: 1, link: '' },
        { id: 'b', pages: 1, link: 'http://x.test/b.pdf' },
      ]),
    );
    expect(r.errors).toEqual([]);
    expect(r.flagged).toEqual(['a', 'b']);
    expect(r.rows.every((x) => x.downloadUrl === '')).toBe(true);
  });
  it('reports a missing catalogues.csv', () => {
    expect(readInput(tmp()).errors[0]).toMatch(/catalogues\.csv/);
  });
});

// ------------------------------------------------------------------ merge

describe('vendor.json merge', () => {
  const row = (id: string, title: string, pages = 2) => ({
    id,
    title,
    downloadUrl: `https://x.test/${id}.pdf`,
    pages,
    pageWidth: 1200,
    pageHeight: 1700,
  });
  it('creates a new file alphabetically with placeholders', () => {
    const { vendor, report } = mergeVendor(null, [row('b', 'Beta'), row('a', 'Alpha')], { slug: 'acme' });
    expect(vendor.catalogues.map((c) => c.id)).toEqual(['a', 'b']);
    expect(vendor.logo).toMatch(/^TODO/);
    expect(report.added).toEqual(['a', 'b']);
  });
  it('keeps manual edits: metadata, titles, download links and custom order', () => {
    const existing = {
      name: 'Acme Ltd',
      partnerType: 'dealer',
      featured: true,
      order: 3,
      logo: '/vendors/acme/logo.png',
      about: 'Edited',
      catalogues: [
        { ...row('b', 'My Beta'), downloadUrl: 'https://r2.test/b.pdf' },
        row('a', 'Alpha'),
        row('gone', 'Gone'),
      ],
    };
    const { vendor, report } = mergeVendor(
      existing,
      [row('a', 'Alpha CSV', 5), row('b', 'Beta CSV'), row('c', 'Gamma')],
      {
        slug: 'acme',
      },
    );
    expect(vendor).toMatchObject({
      name: 'Acme Ltd',
      partnerType: 'dealer',
      order: 3,
      logo: '/vendors/acme/logo.png',
      about: 'Edited',
    });
    expect(vendor.catalogues.map((c) => [c.id, c.title])).toEqual([
      ['b', 'My Beta'],
      ['a', 'Alpha'],
      ['gone', 'Gone'],
      ['c', 'Gamma'],
    ]);
    expect(vendor.catalogues[0].downloadUrl).toBe('https://r2.test/b.pdf');
    expect(vendor.catalogues[1].pages).toBe(5);
    expect(report).toEqual({ added: ['c'], removed: ['gone'], changed: ['a (pages)'] });
    expect(
      mergeVendor(existing, [row('a', 'A')], { prune: true }).vendor.catalogues.map((c) => c.id),
    ).toEqual(['a']);
  });
});

// ------------------------------------------------------------------ move

describe('--move', () => {
  it('moves pages (not legacy thumbs) and leaves nothing behind (plain folders)', () => {
    const input = makeInput([{ id: 'one', pages: 2, legacyThumbs: true }], { one: 'One' });
    const dest = path.join(tmp(), 'public', 'vendors', 'acme');
    const { rows, errors } = readInput(input);
    expect(errors).toEqual([]);
    placeImages(rows, dest, { mode: 'move' });
    expect(
      walkFiles(dest)
        .map((f) => path.relative(dest, f))
        .sort(),
    ).toEqual(['one/p-001.jpg', 'one/p-002.jpg'].map((p) => path.normalize(p)));
    expect(cleanupInput(input).kept).toEqual([]);
    expect(fs.existsSync(input)).toBe(false);
  });
  it('uses git mv for tracked input, so git records renames and the input is git rm-ed', () => {
    const repo = tmp();
    const git = (...a: string[]) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8' });
    git('init', '-q');
    git('config', 'user.email', 't@t.test');
    git('config', 'user.name', 't');
    const input = makeInput([{ id: 'one', pages: 2 }]);
    fs.cpSync(input, path.join(repo, 'staging'), { recursive: true });
    git('add', '-A');
    git('commit', '-qm', 'staging');
    const { rows } = readInput(path.join(repo, 'staging'));
    const { usedGit } = placeImages(rows, path.join(repo, 'public', 'vendors', 'acme'), { mode: 'move' });
    expect(usedGit).toBe(true);
    cleanupInput(path.join(repo, 'staging'));
    expect(fs.existsSync(path.join(repo, 'staging'))).toBe(false);
    const status = git('status', '--porcelain');
    expect(status.match(/^R /gm)).toHaveLength(2);
    expect(status).toMatch(/^D  staging\/converted\/catalogues\.csv/m);
    expect(status).not.toMatch(/^\?\?/m);
  });
});

// ------------------------------------------------------------------ curated list

describe('curated list', () => {
  const v = (slug: string, order: number, featured = true) => ({
    slug,
    name: slug.toUpperCase(),
    partnerType: 'manufacturer' as const,
    featured,
    order,
    logo: '',
    about: '',
    catalogues: [],
  });
  it('keeps featured vendors only, sorted by order then name, without internal fixtures', () => {
    const list = [v('zeta', 2), v('beta', 1), v('alpha', 2), v('hidden', 0, false), v('_example', 0)];
    expect(curatedVendors(list).map((x) => x.slug)).toEqual(['beta', 'alpha', 'zeta']);
    expect(curatedVendors(list, { includeInternal: true })[0].slug).toBe('_example');
  });
  it('filters catalogue titles case- and separator-insensitively, keeping order', () => {
    const cats = ['Glossy Series', 'Probity_Matt Series', 'Matt', 'High Glossy'].map((title, i) => ({
      id: `c${i}`,
      title,
      downloadUrl: '',
      pages: 1,
      pageWidth: 1,
      pageHeight: 1,
    }));
    expect(filterCatalogues(cats, 'gloss').map((c) => c.title)).toEqual(['Glossy Series', 'High Glossy']);
    expect(filterCatalogues(cats, 'MATT series').map((c) => c.title)).toEqual(['Probity_Matt Series']);
    expect(filterCatalogues(cats, '  ')).toHaveLength(4);
  });
});

// ------------------------------------------------------------------ genericity

describe('no vendor-specific code', () => {
  const root = path.resolve(__dirname, '../..');
  const generic = [
    'scripts/vendors',
    'src/services/vendors.ts',
    'src/contracts/vendor.ts',
    'src/components/vendors',
    'src/app/[locale]/(public)/catalogues',
    'src/mocks/fixtures/vendor-partners.ts',
  ]
    .map((p) => path.join(root, p))
    .flatMap((p) => (fs.existsSync(p) ? (fs.statSync(p).isDirectory() ? walkFiles(p) : [p]) : []));
  it('generic code never names a vendor', () => {
    expect(generic.length).toBeGreaterThan(3);
    const slugs = parseVendors(rawVendors)
      .map((v) => v.slug)
      .filter((s) => !s.startsWith('_'));
    // TITLES_CSV keeps the input file's established name; it names a file, not vendor behaviour.
    const offenders = generic.filter((f) => {
      const src = fs.readFileSync(f, 'utf8').replace(/probity-titles-review\.csv/g, '');
      return slugs.some((s) => new RegExp(`\\b${s}\\b`, 'i').test(src));
    });
    expect(offenders).toEqual([]);
  });
});
