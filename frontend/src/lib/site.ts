/**
 * The site's public origin (sitemap, robots.txt, canonical and hreflang links). A production build must set
 * NEXT_PUBLIC_SITE_URL: next.config.ts stops the build otherwise, so placeholder URLs never reach production.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
