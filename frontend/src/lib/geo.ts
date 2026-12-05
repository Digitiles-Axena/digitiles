export const DISTRICTS = [
  { id: 'dhaka', bn: 'ঢাকা', en: 'Dhaka' },
  { id: 'chattogram', bn: 'চট্টগ্রাম', en: 'Chattogram' },
  { id: 'gazipur', bn: 'গাজীপুর', en: 'Gazipur' },
  { id: 'narayanganj', bn: 'নারায়ণগঞ্জ', en: 'Narayanganj' },
  { id: 'sylhet', bn: 'সিলেট', en: 'Sylhet' },
  { id: 'khulna', bn: 'খুলনা', en: 'Khulna' },
  { id: 'rajshahi', bn: 'রাজশাহী', en: 'Rajshahi' },
  { id: 'cumilla', bn: 'কুমিল্লা', en: 'Cumilla' },
  { id: 'bogura', bn: 'বগুড়া', en: 'Bogura' },
  { id: 'barishal', bn: 'বরিশাল', en: 'Barishal' },
] as const;
export type DistrictId = (typeof DISTRICTS)[number]['id'];
export const districtName = (id: string, locale: 'bn' | 'en') =>
  DISTRICTS.find((d) => d.id === id)?.[locale] ?? id;

export const SPACES = [
  'bathroom',
  'kitchen',
  'living',
  'bedroom',
  'balcony',
  'rooftop',
  'outdoor',
  'commercial',
] as const;
export const FINISHES = ['glossy', 'matt', 'satin', 'rustic', 'polished', 'textured'] as const;

/** Finish values arrive in any case ("Glossy", "matt"); translate known ones, show unknown ones as sent. */
export function finishLabel(
  t: { (key: never): string; has: (key: never) => boolean },
  value: string,
): string {
  const key = `taxonomy.finish.${value.toLowerCase()}` as never;
  return t.has(key) ? t(key) : value;
}
export const COLOURS = ['white', 'grey', 'beige', 'brown', 'black', 'blue', 'green', 'multi'] as const;
export const DESIGNS = [
  'marble',
  'wood',
  'stone',
  'concrete',
  'plain',
  'mosaic',
  'terrazzo',
  'brick',
] as const;
export const TYPES = [
  'ceramic',
  'porcelain',
  'vitrified',
  'gvt',
  'mosaic',
  'cement',
  'adhesive',
  'grout',
  'sanitary',
  'cladding',
  'panel',
  'accessory',
] as const;
