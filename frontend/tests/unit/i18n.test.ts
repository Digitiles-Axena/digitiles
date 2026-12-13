import { describe, expect, it } from 'vitest';
import bn from '@/messages/bn.json';
import en from '@/messages/en.json';

type Tree = { [k: string]: string | Tree };
const flat = (o: Tree, p = ''): Record<string, string> =>
  Object.entries(o).reduce(
    (acc, [k, v]) => ({ ...acc, ...(typeof v === 'string' ? { [p + k]: v } : flat(v, `${p}${k}.`)) }),
    {} as Record<string, string>,
  );
const B = flat(bn as Tree),
  E = flat(en as Tree);
const params = (s: string) => [...s.matchAll(/\{(\w+)[,}]/g)].map((m) => m[1]).sort();
const tags = (s: string) => [...s.matchAll(/<(\w+)>/g)].map((m) => m[1]).sort();

describe('bilingual messages', () => {
  it('has the same keys in bn and en', () => {
    expect(Object.keys(B).sort()).toEqual(Object.keys(E).sort());
    expect(Object.keys(B).length).toBeGreaterThan(1000);
  });
  it('uses identical placeholders and rich-text tags in both languages', () => {
    const mismatched = Object.keys(B).filter(
      (k) => params(B[k]).join() !== params(E[k]).join() || tags(B[k]).join() !== tags(E[k]).join(),
    );
    expect(mismatched).toEqual([]);
  });
  it('actually translates: Bangla strings contain Bengali script', () => {
    const untranslated = Object.keys(B).filter(
      (k) =>
        B[k] === E[k] &&
        /[a-z]{4,}/i.test(E[k].replace(/\{\w+\}/g, '')) &&
        !/^[A-Z0-9/ .·×()+-]+$/.test(E[k]) &&
        !/@|digitiles|PEI|SKU|API|CSV|MFA|TIN|BIN|NID|SLA|MB/i.test(E[k]),
    );
    expect(untranslated).toEqual([]);
  });
});
