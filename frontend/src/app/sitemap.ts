import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';
import { catalogService, directoryService } from '@/services/catalog';
import { contentService } from '@/services/content';

export const revalidate = 3600;

/** Verified-only indexing: the public API only returns published products of approved partners and approved professionals. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const statics = [
    '',
    '/marketplace',
    '/dealers',
    '/suppliers',
    '/manufacturers',
    '/transport',
    '/professionals',
    '/visualizer',
    '/calculator',
    '/guide',
    '/inspiration',
    '/services',
    '/help',
    '/contact',
    '/about',
    '/terms',
    '/privacy',
    '/careers',
  ];
  const [products, partners, pros, posts] = await Promise.all([
    catalogService.products({ pageSize: 200 }).catch(() => null),
    directoryService.partners({}).catch(() => null),
    directoryService.professionals({}).catch(() => null),
    contentService.posts().catch(() => null),
  ]);
  const paths = [
    ...statics,
    ...(products?.items ?? []).filter((p) => p.sellerVerified).map((p) => `/marketplace/${p.slug}`),
    ...(partners?.items ?? []).filter((p) => p.verification === 'approved').map((p) => `/dealers/${p.slug}`),
    ...(pros?.items ?? [])
      .filter((p) => p.verification === 'approved')
      .map((p) => `/professionals/${p.slug}`),
    ...(posts?.items ?? []).filter((p) => p.kind !== 'faq').map((p) => `/guide/${p.slug}`),
  ];
  return paths.map((p) => ({
    url: `${SITE_URL}/bn${p}`,
    alternates: { languages: { bn: `${SITE_URL}/bn${p}`, en: `${SITE_URL}/en${p}` } },
  }));
}
