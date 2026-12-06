import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));
export const tx = (text: { bn: string; en: string } | undefined | null, locale: string) =>
  !text ? '' : locale === 'en' ? text.en || text.bn : text.bn || text.en;
/** Safe external link attributes (Section 14). */
export const external = { target: '_blank', rel: 'noopener noreferrer nofollow' } as const;
/** Very small sanitiser for user text: strips tags; React escapes the rest. */
export const plain = (s: string) => s.replace(/<[^>]*>/g, '').slice(0, 5000);
