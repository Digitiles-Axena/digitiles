import { describe, expect, it } from 'vitest';
import { formatMoney, formatNumber, localDigits, toBnDigits } from '@/domain/format';
import { csvCell, toCsv } from '@/lib/csv';
import { safeNext } from '@/lib/redirect';
import { plain } from '@/lib/utils';

describe('locale formatting', () => {
  it('uses Bengali digits by default in bn and Latin on request', () => {
    expect(toBnDigits('2026')).toBe('২০২৬');
    expect(localDigits('12', 'bn')).toBe('১২');
    expect(localDigits('12', 'bn', true)).toBe('12');
    expect(localDigits('12', 'en')).toBe('12');
  });
  it('formats paisa as taka', () => {
    expect(formatMoney(1_650_000, 'en')).toBe('৳ 16,500');
    expect(formatMoney(1_650_000, 'bn')).toMatch(/^৳ [০-৯,]+$/);
    expect(formatMoney(150, 'en')).toBe('৳ 1.5');
  });
  it('groups bn numbers in lakh style', () => {
    expect(formatNumber(1234567, 'bn', {}, true)).toBe('12,34,567');
  });
});

describe('security helpers', () => {
  it('only allows same-site relative redirects', () => {
    expect(safeNext('/account/orders')).toBe('/account/orders');
    expect(safeNext('/bn/partner')).toBe('/partner');
    expect(safeNext('//evil.example')).toBe('/');
    expect(safeNext('https://evil.example')).toBe('/');
    expect(safeNext('/\\evil.example')).toBe('/');
    expect(safeNext(null, '/account')).toBe('/account');
  });
  it('neutralises spreadsheet formulas in CSV exports', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+1')).toBe("'+1");
    expect(csvCell('-2')).toBe("'-2");
    expect(csvCell('@cmd')).toBe("'@cmd");
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(
      toCsv([
        ['h1', 'h2'],
        [1, null],
      ]),
    ).toBe('h1,h2\n1,');
  });
  it('strips markup from user content', () => {
    expect(plain('<img src=x onerror=alert(1)>hello <b>world</b>')).toBe('hello world');
  });
});
