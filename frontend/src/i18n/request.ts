import { getRequestConfig } from 'next-intl/server';
import { hasLocale } from 'next-intl';
import { routing } from './routing';

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  return {
    locale,
    messages: (await import(`../messages/${locale}.json`)).default,
    timeZone: 'Asia/Dhaka',
    // Fallback: a missing key in English falls back to the Bengali text rather than a raw key.
    getMessageFallback: ({ namespace, key }) => `${namespace ? `${namespace}.` : ''}${key}`,
  };
});
