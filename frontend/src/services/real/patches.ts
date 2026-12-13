import type { BackendProduct } from './schemas';

/** Editable text fields of a product, as strings (empty string = cleared). */
export type ProductForm = {
  name: string;
  categoryId: string;
  brand: string;
  size: string;
  finish: string;
  sku: string;
  sqftPerBox: string;
  description: string;
  /** Used by visualizer suggestions: a plain colour word (white, grey…), a pattern word and style tags. */
  colour: string;
  pattern: string;
  styleTags: string[];
};

export const productToForm = (p: BackendProduct): ProductForm => ({
  name: p.name,
  categoryId: String(p.categoryId),
  brand: p.brand ?? '',
  size: p.size ?? '',
  finish: p.finish ?? '',
  sku: p.sku ?? '',
  sqftPerBox: p.sqftPerBox != null ? String(p.sqftPerBox) : '',
  description: p.description ?? '',
  colour: p.colour ?? '',
  pattern: p.pattern ?? '',
  styleTags: p.styleTags ?? [],
});

export type ProductPatch = Partial<{
  name: string;
  categoryId: number;
  brand: string | null;
  size: string | null;
  finish: string | null;
  sku: string | null;
  sqftPerBox: number | null;
  description: string | null;
  colour: string | null;
  pattern: string | null;
  styleTags: string[];
}>;

const TEXT = ['brand', 'size', 'finish', 'sku', 'description', 'colour', 'pattern'] as const;
const sameTags = (a: string[], b: string[]) => [...a].sort().join() === [...b].sort().join();

/**
 * Builds the PATCH body from only the fields that changed (the backend answers 400 for an empty body
 * and 409 if an unchanged SKU is re-sent as a duplicate). A cleared text field is sent as null.
 * Returns an `error` string for input the backend would reject.
 */
export function productPatch(
  original: BackendProduct,
  form: ProductForm,
): { patch: ProductPatch; error?: string } {
  const before = productToForm(original);
  const patch: ProductPatch = {};
  const name = form.name.trim();
  if (name.length < 2) return { patch, error: 'Name is required.' };
  if (name !== before.name) patch.name = name;
  if (form.categoryId !== before.categoryId) {
    const id = Number(form.categoryId);
    if (!Number.isInteger(id) || id <= 0) return { patch, error: 'Choose a category.' };
    patch.categoryId = id;
  }
  for (const k of TEXT) {
    const v = form[k].trim();
    if (v !== before[k]) patch[k] = v === '' ? null : v;
  }
  if (form.sqftPerBox.trim() !== before.sqftPerBox) {
    if (form.sqftPerBox.trim() === '') patch.sqftPerBox = null;
    else {
      const n = Number(form.sqftPerBox);
      if (!Number.isFinite(n) || n <= 0) return { patch, error: 'Sq.ft per box must be a number above 0.' };
      patch.sqftPerBox = n;
    }
  }
  if (!sameTags(form.styleTags, before.styleTags)) patch.styleTags = form.styleTags;
  return { patch };
}

export type ListingPatch = Partial<{ pricePerBox: number; availability: 'IN_STOCK' | 'OUT_OF_STOCK' }>;

export function listingPatch(
  original: { pricePerBox: number; availability: 'IN_STOCK' | 'OUT_OF_STOCK' },
  price: string,
  availability: 'IN_STOCK' | 'OUT_OF_STOCK',
): { patch: ListingPatch; error?: string } {
  const patch: ListingPatch = {};
  const n = Number(price);
  if (!Number.isFinite(n) || n <= 0) return { patch, error: 'Price must be a number above 0.' };
  if (n !== original.pricePerBox) patch.pricePerBox = n;
  if (availability !== original.availability) patch.availability = availability;
  return { patch };
}

export type CategoryPatch = Partial<{ name: string; description: string | null }>;

export function categoryPatch(
  original: { name: string; description?: string | null },
  name: string,
  description: string,
): { patch: CategoryPatch; error?: string } {
  const patch: CategoryPatch = {};
  const n = name.trim();
  if (n.length < 2) return { patch, error: 'Name is required.' };
  if (n !== original.name) patch.name = n;
  const d = description.trim();
  if (d !== (original.description ?? '')) patch.description = d === '' ? null : d;
  return { patch };
}
