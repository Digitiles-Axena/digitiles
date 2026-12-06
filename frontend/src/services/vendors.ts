import { Vendor, isPlaceholder, type VendorCatalogue, type VendorWithSlug } from '@/contracts/vendor';
import type { LocalizedText } from '@/contracts';
import { rawVendors } from '@/lib/vendors';

/**
 * Curated vendors and their catalogues. The data is static (vendors/<slug>/vendor.json, bundled through the
 * generated src/lib/vendors.ts), so there is no network call — but components still read it through this service.
 * Every file is validated with the Zod contract at load: a broken vendor.json fails the build, not the visitor.
 */
export function parseVendors(raw: { slug: string; data: unknown }[]): VendorWithSlug[] {
  return raw.map(({ slug, data }) => {
    const r = Vendor.safeParse(data);
    if (!r.success) throw new Error(`vendors/${slug}/vendor.json is invalid: ${r.error.message}`);
    return { ...r.data, slug };
  });
}

const ALL = parseVendors(rawVendors);

/** Slugs starting with "_" are internal fixtures (vendors/_example): never listed or prerendered in production. */
export const isInternalSlug = (slug: string) => slug.startsWith('_');
const hideInternal = () => process.env.NODE_ENV === 'production';

export const byOrder = (a: VendorWithSlug, b: VendorWithSlug) =>
  a.order - b.order || a.name.localeCompare(b.name);

/** The curated list: featured vendors, sorted by `order` (then name). */
export function curatedVendors(list: VendorWithSlug[], { includeInternal = false } = {}) {
  return list.filter((v) => v.featured && (includeInternal || !isInternalSlug(v.slug))).sort(byOrder);
}

/** Case- and accent-insensitive title search; keeps vendor.json order. */
export function filterCatalogues(list: VendorCatalogue[], query: string) {
  const fold = (s: string) =>
    s
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[_\s]+/g, ' ')
      .trim();
  const q = fold(query);
  if (!q) return list;
  const words = q.split(' ');
  return list.filter((c) => {
    const t = fold(c.title);
    return words.every((w) => t.includes(w));
  });
}

export const vendorAssets = {
  page: (slug: string, id: string, n: number) => `/vendors/${slug}/${id}/p-${String(n).padStart(3, '0')}.jpg`,
  /** The cover is simply the first full-quality page. */
  cover: (slug: string, id: string) => `/vendors/${slug}/${id}/p-001.jpg`,
};

/** Logo path if it is a real same-origin image, otherwise null (placeholder). */
export const vendorLogo = (v: Pick<VendorWithSlug, 'logo'>) =>
  !isPlaceholder(v.logo) && v.logo.startsWith('/') ? v.logo : null;
/** About text for a locale, or '' when it is still a placeholder. */
export function vendorAbout(v: Pick<VendorWithSlug, 'about'>, locale: string) {
  const a = v.about as string | LocalizedText;
  const s = typeof a === 'string' ? a : locale === 'en' ? a.en || a.bn : a.bn || a.en;
  return isPlaceholder(s) ? '' : s;
}

export const vendorService = {
  /** Every vendor that may be shown (internal fixtures only outside production). */
  all: () => ALL.filter((v) => !hideInternal() || !isInternalSlug(v.slug)),
  curated: () => curatedVendors(ALL, { includeInternal: !hideInternal() }),
  vendor: (slug: string) => vendorService.all().find((v) => v.slug === slug) ?? null,
  catalogue: (slug: string, id: string) => {
    const vendor = vendorService.vendor(slug);
    const catalogue = vendor?.catalogues.find((c) => c.id === id);
    return vendor && catalogue ? { vendor, catalogue } : null;
  },
};
