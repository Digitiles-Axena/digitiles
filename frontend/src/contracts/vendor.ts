import { z } from 'zod';
import { PartnerType } from './auth';
import { LocalizedText } from './common';

/** Folder names / URL segments: lowercase letters, digits and single hyphens. */
export const VENDOR_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Vendor slugs may start with "_" (internal fixtures such as `_example`, hidden in production). */
export const VENDOR_SLUG_RE = /^_?[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const VendorCatalogue = z.object({
  id: z.string().regex(VENDOR_ID_RE),
  /** Shown exactly as given (never translated). */
  title: z.string().trim().min(1),
  /** Empty string hides the Download button. */
  downloadUrl: z.union([z.literal(''), z.string().url().startsWith('https://')]),
  pages: z.number().int().min(1),
  /** Pixel size of the first full page (p-001.jpg), used for the viewer's aspect box. */
  pageWidth: z.number().int().positive(),
  pageHeight: z.number().int().positive(),
});
export type VendorCatalogue = z.infer<typeof VendorCatalogue>;

/**
 * vendors/<slug>/vendor.json. `logo` is a same-origin path (e.g. /vendors/<slug>/logo.png) and `about` plain text
 * or {bn, en}; either may hold a "TODO…" placeholder, which the UI hides.
 */
export const Vendor = z
  .object({
    name: z.string().trim().min(1),
    partnerType: PartnerType,
    featured: z.boolean(),
    order: z.number(),
    logo: z.string(),
    about: z.union([z.string(), LocalizedText]),
    catalogues: z.array(VendorCatalogue),
  })
  .superRefine((v, ctx) => {
    const ids = new Set<string>();
    const titles = new Set<string>();
    v.catalogues.forEach((c, i) => {
      if (ids.has(c.id))
        ctx.addIssue({ code: 'custom', path: ['catalogues', i, 'id'], message: `duplicate id ${c.id}` });
      const t = c.title.trim().toLowerCase();
      if (titles.has(t))
        ctx.addIssue({
          code: 'custom',
          path: ['catalogues', i, 'title'],
          message: `duplicate title ${c.title}`,
        });
      ids.add(c.id);
      titles.add(t);
    });
  });
export type Vendor = z.infer<typeof Vendor>;
export type VendorWithSlug = Vendor & { slug: string };

/** True for empty values and "TODO…" placeholders, which are never shown to visitors. */
export const isPlaceholder = (s: string | null | undefined) => !s || !s.trim() || /^\s*TODO\b/i.test(s);
