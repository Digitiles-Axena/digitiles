/**
 * Rule-based tile suggestions: the same ranking as the backend's fallback (backend/src/services/recommend.js),
 * used by the mock API. Pure functions; prices in paisa.
 */
import type { RecommendInput, RecommendResult, StyleTag, TileColour } from '@/contracts';

export interface RecommendCandidate {
  id: string;
  /** Name, brand, colour, design and finish, lower-cased, for colour and keyword matching. */
  text: string;
  styleTags: string[];
  surfaces: ('floor' | 'wall')[];
  pricePerBox: number | null;
  sqftPerBox: number | null;
  inStock: boolean;
  /** True when an approved product texture exists. */
  texture: boolean;
}

export const WASTAGE = 1.1;

const COLOUR_WORDS: Record<TileColour, string[]> = {
  white: ['white', 'সাদা', 'শ্বেত'],
  cream: ['cream', 'ivory', 'ক্রিম'],
  beige: ['beige', 'sand', 'বেইজ'],
  grey: ['grey', 'gray', 'silver', 'ধূসর', 'ছাই'],
  black: ['black', 'charcoal', 'কালো'],
  brown: ['brown', 'wood', 'walnut', 'oak', 'বাদামি', 'কাঠ'],
  blue: ['blue', 'navy', 'নীল'],
  green: ['green', 'সবুজ'],
};

const COLOUR_NAMES: Record<TileColour, [string, string]> = {
  white: ['white', 'সাদা'],
  cream: ['cream', 'ক্রিম'],
  beige: ['beige', 'বেইজ'],
  grey: ['grey', 'ধূসর'],
  black: ['black', 'কালো'],
  brown: ['brown', 'বাদামি'],
  blue: ['blue', 'নীল'],
  green: ['green', 'সবুজ'],
};

const STYLE_NAMES: Record<StyleTag, [string, string]> = {
  modern: ['modern', 'আধুনিক'],
  minimalist: ['minimalist', 'মিনিমালিস্ট'],
  luxury: ['luxury', 'বিলাসী'],
  contemporary: ['contemporary', 'সমসাময়িক'],
  classic: ['classic', 'ক্লাসিক'],
  industrial: ['industrial', 'ইন্ডাস্ট্রিয়াল'],
};

type Reason =
  | { kind: 'colour'; value: TileColour }
  | { kind: 'style'; value: StyleTag }
  | { kind: 'budget' | 'texture' | 'stock' };

/** Boxes × price for a surface, when the area, coverage and price are known. */
export function surfaceCost(c: RecommendCandidate, areaSqft: number | undefined): number | null {
  if (!areaSqft || !c.sqftPerBox || c.sqftPerBox <= 0 || !c.pricePerBox) return null;
  return Math.ceil((areaSqft * WASTAGE) / c.sqftPerBox) * c.pricePerBox;
}

const words = (text: string) =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 3);

function wantedColours(input: RecommendInput): TileColour[] {
  const out = new Set(input.colours);
  const t = input.text.toLowerCase();
  for (const [c, list] of Object.entries(COLOUR_WORDS) as [TileColour, string[]][])
    if (list.some((w) => t.includes(w))) out.add(c);
  return [...out];
}

function scoreFor(
  c: RecommendCandidate,
  surface: 'floor' | 'wall',
  input: RecommendInput,
  colours: TileColour[],
  textWords: string[],
) {
  const reasons: Reason[] = [];
  let score = 0;
  const matched = colours.filter((col) => COLOUR_WORDS[col].some((w) => c.text.includes(w)));
  if (matched[0]) {
    score += 3;
    reasons.push({ kind: 'colour', value: matched[0] });
  }
  if (input.style && c.styleTags.includes(input.style)) {
    score += 2;
    reasons.push({ kind: 'style', value: input.style });
  }
  const hits = textWords.filter((w) => c.text.includes(w)).length;
  if (hits) score += Math.min(3, hits);
  if (input.budget) {
    const cost = surfaceCost(c, input.areaSqft[surface]);
    const share = input.surfaces.length > 1 ? 0.6 : 1;
    if (cost !== null && cost <= input.budget * share) {
      score += 2;
      reasons.push({ kind: 'budget' });
    }
  }
  if (c.texture) {
    score += 1.5;
    reasons.push({ kind: 'texture' });
  }
  if (c.inStock) {
    score += 1;
    reasons.push({ kind: 'stock' });
  }
  return { score, reasons };
}

function reasonText(reasons: Reason[], surface: 'floor' | 'wall', locale: 'bn' | 'en'): string {
  const i = locale === 'bn' ? 1 : 0;
  const parts = reasons.slice(0, 3).map((r) => {
    switch (r.kind) {
      case 'colour':
        return i ? `${COLOUR_NAMES[r.value][1]} রঙের সঙ্গে মেলে` : `matches ${COLOUR_NAMES[r.value][0]}`;
      case 'style':
        return i ? `${STYLE_NAMES[r.value][1]} স্টাইলের` : `tagged ${STYLE_NAMES[r.value][0]}`;
      case 'budget':
        return i ? 'বাজেটের মধ্যে' : 'fits the budget';
      case 'texture':
        return i ? 'আসল পণ্যের টেক্সচার' : 'real product texture';
      default:
        return i ? 'স্টকে আছে' : 'in stock';
    }
  });
  if (parts.length === 0)
    parts.push(
      i
        ? `${surface === 'floor' ? 'মেঝে' : 'দেয়াল'}র জন্য উপযোগী`
        : `suits the ${surface === 'floor' ? 'floor' : 'walls'}`,
    );
  const s = parts.join(', ');
  return i ? `${s}।` : `${s[0]!.toUpperCase()}${s.slice(1)}.`;
}

/** Leaves out candidates for no requested surface, or that cannot fit the budget on any requested surface. */
export function filterCandidates(all: RecommendCandidate[], input: RecommendInput): RecommendCandidate[] {
  return all.filter((c) => {
    if (!c.surfaces.some((s) => input.surfaces.includes(s))) return false;
    if (!input.budget) return true;
    const costs = input.surfaces
      .filter((s) => c.surfaces.includes(s))
      .map((s) => surfaceCost(c, input.areaSqft[s]))
      .filter((v): v is number => v !== null);
    return costs.length === 0 || Math.min(...costs) <= input.budget;
  });
}

/** Ranked suggestions without AI: the k-th design takes the k-th best product for each surface. */
export function rulesRecommend(all: RecommendCandidate[], input: RecommendInput): RecommendResult {
  const candidates = filterCandidates(all, input);
  const colours = wantedColours(input);
  const textWords = words(input.text);
  const ranked = Object.fromEntries(
    input.surfaces.map((s) => [
      s,
      candidates
        .filter((c) => c.surfaces.includes(s))
        .map((c) => ({ c, ...scoreFor(c, s, input, colours, textWords) }))
        .sort(
          (a, b) =>
            b.score - a.score ||
            (a.c.pricePerBox ?? Infinity) - (b.c.pricePerBox ?? Infinity) ||
            a.c.id.localeCompare(b.c.id),
        ),
    ]),
  ) as Record<'floor' | 'wall', { c: RecommendCandidate; score: number; reasons: Reason[] }[]>;
  const designs: RecommendResult['designs'] = [];
  if (input.surfaces.some((s) => ranked[s].length === 0)) return { source: 'rules', designs };
  const seen = new Set<string>();
  for (let k = 0; designs.length < input.alternatives && k < 40; k++) {
    const used = new Set<string>();
    const picks = input.surfaces.map((s) => {
      const list = ranked[s];
      const pick = list.slice(k).find((r) => !used.has(r.c.id)) ?? list[Math.min(k, list.length - 1)]!;
      used.add(pick.c.id);
      return { s, pick };
    });
    const key = picks.map((p) => p.pick.c.id).join();
    if (seen.has(key)) {
      if (input.surfaces.every((s) => k >= ranked[s].length)) break;
      continue;
    }
    seen.add(key);
    const costs = picks.map(({ s, pick }) => surfaceCost(pick.c, input.areaSqft[s]));
    designs.push({
      items: picks.map(({ s, pick }) => ({
        surface: s,
        productId: pick.c.id,
        reason: reasonText(pick.reasons, s, input.locale),
      })),
      estimatedCost: costs.every((c): c is number => c !== null) ? costs.reduce((a, b) => a + b, 0) : null,
    });
  }
  return { source: 'rules', designs };
}
