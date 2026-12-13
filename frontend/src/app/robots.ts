import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

export default function robots(): MetadataRoute.Robots {
  // Only areas a crawler could reach from public links are listed. Admin, the mock API and dev-only pages are NOT
  // listed: robots.txt is public, and naming them would only point people to them. They are kept out of search by the
  // X-Robots-Tag header (next.config.ts) and noindex metadata instead.
  const priv = ['/account', '/partner', '/pro', '/cart', '/checkout', '/rfq'];
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['bn', 'en'].flatMap((l) => priv.map((p) => `/${l}${p}`)),
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
