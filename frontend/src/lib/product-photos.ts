// Product photos live in public/products/<id>.jpg. Products not listed here
// fall back to the drawn TileSwatch. Used by the product card (home, marketplace)
// and the product detail page so both always show the same picture.
const PRODUCT_PHOTOS = new Set([
  'pr-alpine',
  'pr-greymortar',
  'pr-woodgrain',
  'pr-archmatt',
  'pr-statuario',
  'pr-carrarawall',
  'pr-oakplank',
  'pr-subway',
]);

export function productPhoto(id: string): string | null {
  return PRODUCT_PHOTOS.has(id) ? `/products/${id}.jpg` : null;
}
