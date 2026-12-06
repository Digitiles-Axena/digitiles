/** Locale formatting. bn uses Bengali digits + lakh/crore grouping via Intl bn-BD; optional Latin digits toggle. */
export type AppLocale = 'bn' | 'en';

export function intlLocale(locale: AppLocale, latinDigits = false): string {
  if (locale === 'bn') return latinDigits ? 'bn-BD-u-nu-latn' : 'bn-BD';
  return 'en-BD';
}

export function formatNumber(
  n: number,
  locale: AppLocale,
  opts: Intl.NumberFormatOptions = {},
  latinDigits = false,
) {
  return new Intl.NumberFormat(intlLocale(locale, latinDigits), opts).format(n);
}

/** paisa → "৳ ১৬,৫০০" / "৳ 16,500". Whole taka unless paisa present. */
export function formatMoney(paisa: number, locale: AppLocale, latinDigits = false) {
  const taka = paisa / 100;
  const s = formatNumber(
    taka,
    locale,
    { maximumFractionDigits: Number.isInteger(taka) ? 0 : 2, minimumFractionDigits: 0 },
    latinDigits,
  );
  return `৳ ${s}`;
}

const DHAKA = 'Asia/Dhaka';
export function formatDate(
  iso: string,
  locale: AppLocale,
  opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' },
  latinDigits = false,
) {
  return new Intl.DateTimeFormat(intlLocale(locale, latinDigits), { timeZone: DHAKA, ...opts }).format(
    new Date(iso),
  );
}
export function formatDateTime(iso: string, locale: AppLocale, latinDigits = false) {
  return formatDate(
    iso,
    locale,
    { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' },
    latinDigits,
  );
}

/** Convert ASCII digits in a string to Bengali digits (for codes like "600×600"). */
const BN = '০১২৩৪৫৬৭৮৯';
export const toBnDigits = (s: string) => s.replace(/\d/g, (d) => BN[Number(d)]);
export const localDigits = (s: string, locale: AppLocale, latin = false) =>
  locale === 'bn' && !latin ? toBnDigits(s) : s;
