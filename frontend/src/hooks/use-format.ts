'use client';
import { useLocale } from 'next-intl';
import { usePrefs } from '@/components/providers';
import {
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
  localDigits,
  type AppLocale,
} from '@/domain/format';
import { tx } from '@/lib/utils';

export function useFormat() {
  const locale = useLocale() as AppLocale;
  const { latinDigits } = usePrefs();
  return {
    locale,
    money: (paisa: number) => formatMoney(paisa, locale, latinDigits),
    num: (n: number, o?: Intl.NumberFormatOptions) => formatNumber(n, locale, o, latinDigits),
    date: (iso: string, o?: Intl.DateTimeFormatOptions) => formatDate(iso, locale, o, latinDigits),
    dateTime: (iso: string) => formatDateTime(iso, locale, latinDigits),
    digits: (s: string) => localDigits(s, locale, latinDigits),
    tx: (t: { bn: string; en: string } | null | undefined) => tx(t, locale),
  };
}
