// Placeholder (dummy, generated) logos for the mock dealers, in public/dealers/<id>.webp.
// Not real brands: replace them with each dealer's own logo before launch.
const DEALER_LOGOS = new Set(
  ['gulshan', 'mirpur', 'chattogram', 'sylhet', 'khulna', 'uttara', 'narayanganj'].map((n) => `pa-${n}`),
);

export const dealerLogo = (id: string) => (DEALER_LOGOS.has(id) ? `/dealers/${id}.webp` : null);
