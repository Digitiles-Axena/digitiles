import type { Partner } from '@/contracts';
import { vendorAbout, vendorService } from '@/services/vendors';
import { daysAgo } from './time';

/**
 * Every curated vendor (vendors/<slug>/vendor.json) is also a verified partner of its partnerType in the mock API,
 * so it shows up in the partner directory, search and the sitemap like any other partner. Generated from the
 * vendor data only: no products, no contact details (public pages carry no personal data), and no location until
 * the vendor supplies one. Vendors whose slug already belongs to a fixture partner are left to that fixture.
 */
export function withVendorPartners(list: Partner[]): Partner[] {
  const taken = new Set(list.map((p) => p.slug));
  const extra = vendorService
    .all()
    .filter((v) => !v.slug.startsWith('_') && !taken.has(v.slug))
    .map<Partner>((v) => {
      const bn = vendorAbout(v, 'bn');
      const en = vendorAbout(v, 'en');
      return {
        id: `pa-vendor-${v.slug}`,
        slug: v.slug,
        name: v.name,
        type: v.partnerType,
        verification: 'approved',
        district: '',
        area: '',
        about: {
          bn: bn || `${v.name} — যাচাইকৃত পার্টনার। তাদের প্রোডাক্ট ক্যাটালগ দেখুন।`,
          en: en || `${v.name} — verified partner. Browse their product catalogues.`,
        },
        rating: 0,
        reviewCount: 0,
        branches: [],
        brands: [v.name],
        coverageDistricts: [],
        contact: null,
        swatch: { base: '#EEF1F4', accent: '#172033', pattern: 'plain' },
        joinedAt: daysAgo(30),
      };
    });
  return [...list, ...extra];
}
