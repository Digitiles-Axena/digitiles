import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

export default function robots(): MetadataRoute.Robots {
  // Private workspaces are disallowed; admin is additionally never linked and noindex'd.
  const priv = [
    '/account',
    '/partner',
    '/pro',
    '/admin',
    '/cart',
    '/checkout',
    '/rfq',
    '/design-preview',
    '/session-expired',
  ];
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/mock-api/', ...['bn', 'en'].flatMap((l) => priv.map((p) => `/${l}${p}`))],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
