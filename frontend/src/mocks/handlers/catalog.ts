import type { Product } from '@/contracts';
import { totalStock } from '@/domain/lots';
import { getDb } from '../db';
import { E, isPublic, optionalUser, paginate, route, str, toCard } from '../http';

/** Bengali ↔ English synonyms + common typos for typo-tolerant search (Section 6.3). */
const SYNONYMS: Record<string, string[]> = {
  tiles: ['টাইলস', 'টাইল', 'tile', 'tiels', 'tils'],
  floor: ['ফ্লোর', 'মেঝে', 'flor'],
  wall: ['ওয়াল', 'দেয়াল', 'দেওয়াল'],
  bathroom: ['বাথরুম', 'বাথ', 'toilet', 'washroom', 'bathrom'],
  kitchen: ['কিচেন', 'রান্নাঘর', 'kichen'],
  marble: ['মার্বেল', 'marbel'],
  wood: ['উড', 'কাঠ', 'wooden'],
  white: ['হোয়াইট', 'সাদা'],
  grey: ['গ্রে', 'ধূসর', 'gray'],
  mortar: ['মর্টার', 'morter'],
  cement: ['সিমেন্ট', 'siment'],
  adhesive: ['আঠা', 'অ্যাডহেসিভ', 'adhesiv'],
  rak: ['র‍্যাক', 'rak ceramics'],
  'anti-skid': ['অ্যান্টি-স্কিড', 'antiskid', 'non slip', 'non-slip'],
};

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[×x]/g, 'x')
    .replace(/[^\p{L}\p{N}x]+/gu, ' ')
    .trim();

function expand(q: string): string[] {
  const terms = fold(q).split(' ').filter(Boolean);
  const out = new Set<string>();
  for (const t of terms) {
    out.add(t);
    for (const [k, alts] of Object.entries(SYNONYMS)) {
      const all = [k, ...alts].map(fold);
      if (all.some((a) => a === t || (t.length > 3 && levenshtein(a, t) <= 1)))
        all.forEach((a) => out.add(a));
    }
  }
  return [...out];
}
function levenshtein(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

function haystack(p: Product) {
  const db = getDb();
  const brand = db.brands.find((b) => b.id === p.brandId)?.name ?? '';
  const cat = db.categories.find((c) => c.id === p.categoryId);
  return fold(
    [
      p.name.bn,
      p.name.en,
      brand,
      cat?.name.bn,
      cat?.name.en,
      p.colour,
      p.design,
      p.type,
      ...p.spaces,
      ...p.variants.map((v) => `${v.size} ${v.finish} ${v.sku}`),
    ].join(' '),
  );
}

export function score(p: Product, q: string): number {
  const h = haystack(p);
  const terms = expand(q);
  let s = 0;
  for (const t of terms) if (h.includes(t)) s += t.length > 2 ? 2 : 1;
  for (const raw of fold(q).split(' '))
    if (raw.length > 3 && h.split(' ').some((w) => levenshtein(w, raw) === 1)) s += 1;
  return s;
}

const list = (url: URL, k: string) =>
  url.searchParams
    .getAll(k)
    .flatMap((v) => v.split(','))
    .filter(Boolean);

export function queryProducts(url: URL) {
  const db = getDb();
  const q = url.searchParams.get('q') ?? '';
  const category = url.searchParams.get('category');
  const brands = list(url, 'brand');
  const sizes = list(url, 'size');
  const finishes = list(url, 'finish');
  const colours = list(url, 'colour');
  const origins = list(url, 'origin');
  const space = url.searchParams.get('space');
  const design = url.searchParams.get('design');
  const type = url.searchParams.get('type');
  const district = url.searchParams.get('district');
  const priceMin = Number(url.searchParams.get('priceMin') ?? 0) * 100;
  const priceMax = Number(url.searchParams.get('priceMax') ?? 0) * 100;
  const verified = url.searchParams.get('verified') === 'true';
  const inStock = url.searchParams.get('inStock') === 'true';
  const antiSkid = url.searchParams.get('antiSkid') === 'true';
  const sort = url.searchParams.get('sort') ?? 'relevance';

  let items = db.products.filter(isPublic).map((p) => ({ p, s: q ? score(p, q) : 0 }));
  if (q) items = items.filter((x) => x.s > 0);
  items = items.filter(({ p }) => {
    const cat = db.categories.find((c) => c.id === p.categoryId);
    const brand = db.brands.find((b) => b.id === p.brandId)?.name ?? '';
    const partner = db.partners.find((x) => x.id === p.partnerId);
    const price = p.variants[0].pricePerBox;
    return (
      (!category || cat?.slug === category || cat?.id === category) &&
      (!brands.length || brands.includes(brand)) &&
      (!sizes.length || p.variants.some((v) => sizes.includes(v.size))) &&
      (!finishes.length || p.variants.some((v) => finishes.includes(v.finish))) &&
      (!colours.length || colours.includes(p.colour)) &&
      (!origins.length || origins.includes(p.specs.origin)) &&
      (!space || p.spaces.includes(space)) &&
      (!design || p.design === design) &&
      (!type || p.type === type) &&
      (!district || partner?.district === district || partner?.coverageDistricts.includes(district)) &&
      (!priceMin || price >= priceMin) &&
      (!priceMax || price <= priceMax) &&
      (!verified || partner?.verification === 'approved') &&
      (!inStock || p.variants.some((v) => totalStock(v.lots) > 0)) &&
      (!antiSkid || p.specs.antiSkid)
    );
  });
  const price = (p: Product) => p.variants[0].pricePerBox;
  items.sort((a, b) =>
    sort === 'price_asc'
      ? price(a.p) - price(b.p)
      : sort === 'price_desc'
        ? price(b.p) - price(a.p)
        : sort === 'newest'
          ? b.p.createdAt.localeCompare(a.p.createdAt)
          : sort === 'trending'
            ? b.p.trending - a.p.trending
            : b.s - a.s || b.p.trending - a.p.trending,
  );
  return items.map((x) => x.p);
}

const facet = (vals: string[]) =>
  Object.entries(vals.reduce<Record<string, number>>((m, v) => ({ ...m, [v]: (m[v] ?? 0) + 1 }), {}))
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count);

export const catalogHandlers = [
  route('get', '/catalog/categories', () => ({ items: getDb().categories })),
  route('get', '/catalog/brands', () => ({ items: getDb().brands })),
  route('get', '/catalog/products', ({ url }) => {
    const items = queryProducts(url);
    const db = getDb();
    const res = paginate(items.map(toCard), url, 12);
    return {
      ...res,
      facets: {
        brands: facet(items.map((p) => db.brands.find((b) => b.id === p.brandId)?.name ?? '')),
        sizes: facet(items.flatMap((p) => p.variants.map((v) => v.size))),
        finishes: facet(items.flatMap((p) => p.variants.map((v) => v.finish))),
        colours: facet(items.map((p) => p.colour)),
        origins: facet(items.map((p) => p.specs.origin)),
      },
    };
  }),
  route('get', '/catalog/products/:slug', ({ params }) => {
    const db = getDb();
    const product = db.products.find((p) => p.slug === params.slug || p.id === params.slug);
    if (!product || !isPublic(product)) throw E.notFound();
    const partner = db.partners.find((x) => x.id === product.partnerId)!;
    const related = db.products
      .filter(
        (p) =>
          isPublic(p) &&
          p.id !== product.id &&
          (p.categoryId === product.categoryId || p.design === product.design),
      )
      .slice(0, 4)
      .map(toCard);
    // compare-offers: same brand + same design + same first size from other partners
    const offers = db.products
      .filter(
        (p) =>
          isPublic(p) &&
          p.brandId === product.brandId &&
          p.variants[0].size === product.variants[0].size &&
          p.design === product.design,
      )
      .map((p) => ({
        partnerId: p.partnerId,
        partnerName: db.partners.find((x) => x.id === p.partnerId)!.name,
        pricePerBox: p.variants[0].pricePerBox,
        verified: true,
      }));
    return {
      product,
      brand: db.brands.find((b) => b.id === product.brandId)!,
      category: db.categories.find((c) => c.id === product.categoryId)!,
      partner: { ...partner, contact: null },
      related,
      offers,
    };
  }),
  route('get', '/search/suggest', ({ url }) => {
    const q = url.searchParams.get('q') ?? '';
    if (q.trim().length < 1) return { items: [] };
    const db = getDb();
    const prods = queryProducts(new URL(`http://x/?q=${encodeURIComponent(q)}`))
      .slice(0, 5)
      .map((p) => ({
        kind: 'product',
        label: `${p.name.bn} · ${p.name.en}`,
        href: `/marketplace/${p.slug}`,
      }));
    const f = fold(q);
    const cats = db.categories
      .filter((c) => fold(c.name.bn + ' ' + c.name.en).includes(f))
      .slice(0, 3)
      .map((c) => ({
        kind: 'category',
        label: `${c.name.bn} · ${c.name.en}`,
        href: `/marketplace?category=${c.slug}`,
      }));
    const parts = db.partners
      .filter((p) => p.verification === 'approved' && fold(p.name).includes(f))
      .slice(0, 3)
      .map((p) => ({ kind: 'partner', label: p.name, href: `/dealers/${p.slug}` }));
    const pros = db.professionals
      .filter(
        (p) =>
          p.verification === 'approved' &&
          fold(p.name + ' ' + p.skills.join(' ') + ' ' + p.profession).includes(f),
      )
      .slice(0, 3)
      .map((p) => ({ kind: 'professional', label: p.name, href: `/professionals/${p.slug}` }));
    return {
      items: [
        ...prods,
        ...cats,
        ...parts,
        ...pros,
        { kind: 'query', label: q, href: `/marketplace?q=${encodeURIComponent(q)}` },
      ],
    };
  }),

  route('get', '/partners', ({ url, request }) => {
    const db = getDb();
    const type = url.searchParams.get('type');
    const district = url.searchParams.get('district');
    const q = fold(url.searchParams.get('q') ?? '');
    const types = type === 'dealer' ? ['dealer', 'showroom'] : type ? [type] : ['dealer', 'showroom'];
    const items = db.partners.filter(
      (p) =>
        p.verification === 'approved' &&
        types.includes(p.type) &&
        (!district || p.district === district || p.coverageDistricts.includes(district)) &&
        (!q || fold(`${p.name} ${p.area} ${p.district} ${p.brands.join(' ')}`).includes(q)),
    );
    const signedIn = !!optionalUser(request);
    return paginate(
      items.map((p) => ({ ...p, contact: signedIn ? p.contact : null })),
      url,
      12,
    );
  }),
  route('get', '/partners/:slug', ({ params }) => {
    const db = getDb();
    const partner = db.partners.find((p) => p.slug === params.slug);
    if (!partner || partner.verification !== 'approved') throw E.notFound();
    return {
      partner: { ...partner, contact: null },
      products: db.products.filter((p) => p.partnerId === partner.id && isPublic(p)).map(toCard),
      reviews: db.reviews.filter((r) => r.targetType === 'partner' && r.targetId === partner.id),
    };
  }),
  /** Contact details: only for signed-in users and approved partners (Figma 03 "অনুমোদিত হলে"). */
  route('get', '/partners/:id/contact', ({ params, request }) => {
    const user = optionalUser(request);
    if (!user) throw E.unauth();
    const partner = getDb().partners.find((p) => p.id === params.id);
    if (!partner || partner.verification !== 'approved') throw E.notFound();
    return { contact: partner.contact };
  }),

  route('get', '/professionals', ({ url }) => {
    const db = getDb();
    const profession = url.searchParams.get('profession');
    const district = url.searchParams.get('district');
    const q = fold(url.searchParams.get('q') ?? '');
    const items = db.professionals.filter(
      (p) =>
        p.verification === 'approved' &&
        (!profession || p.profession === profession) &&
        (!district || p.serviceAreas.includes(district)) &&
        (!q ||
          fold(
            `${p.name} ${p.skills.join(' ')} ${p.profession} ${p.serviceAreas.join(' ')} ${p.bio.bn} ${p.bio.en}`,
          ).includes(q)),
    );
    return paginate(items, url, 12);
  }),
  route('get', '/professionals/:slug', ({ params }) => {
    const db = getDb();
    const pro = db.professionals.find((p) => p.slug === params.slug);
    if (!pro || pro.verification !== 'approved') throw E.notFound();
    return {
      professional: pro,
      reviews: db.reviews.filter((r) => r.targetType === 'professional' && r.targetId === pro.id),
    };
  }),
  route('get', '/reviews', ({ url }) => ({
    items: getDb().reviews.filter(
      (r) =>
        r.targetType === url.searchParams.get('targetType') &&
        r.targetId === url.searchParams.get('targetId'),
    ),
  })),
  route('get', '/catalog/trending', () => ({
    items: getDb()
      .products.filter(isPublic)
      .sort((a, b) => b.trending - a.trending)
      .slice(0, 8)
      .map(toCard),
  })),
  route('post', '/search/image', ({ body }) => {
    if (!str(body.name)) throw E.validation('একটি ছবি দিন।', 'Please provide an image.');
    return { status: 'staged', items: [] };
  }),
];
