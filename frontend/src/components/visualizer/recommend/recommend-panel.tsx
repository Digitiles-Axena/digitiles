'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useMutation, useQueries } from '@tanstack/react-query';
import { Sparkles, Wand2 } from 'lucide-react';
import {
  RECOMMEND_MAX_TEXT,
  StyleTag,
  TileColour,
  type RecommendInput,
  type RecommendResult,
} from '@/contracts';
import type { RoomType } from '@/domain/room';
import { useFormat } from '@/hooks/use-format';
import { useSession } from '@/hooks/use-session';
import { Link, usePathname } from '@/i18n/navigation';
import { catalogService } from '@/services/catalog';
import { ApiError } from '@/services/http';
import { visualizerService } from '@/services/visualizer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox, Switch } from '@/components/ui/checkbox';
import { Alert } from '@/components/ui/feedback';
import { Input, Label, Select, Textarea } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { SourceBadge } from '../room/room-panel';
import { toVizProduct, type VizProduct } from '../room/viz-products';

import type { SuggestionPicks } from './apply';

type Kind = 'floor' | 'wall';

const SWATCH: Record<TileColour, string> = {
  white: '#F7F7F5',
  cream: '#F1E8D2',
  beige: '#D9C7A7',
  grey: '#9DA3A8',
  black: '#2B2B2B',
  brown: '#7A5538',
  blue: '#5B7FA8',
  green: '#6E8F6A',
};

/** Products of a result, loaded when the picker lists do not have them (same cache keys as useVizProducts). */
function useSuggestedProducts(
  result: RecommendResult | undefined,
  productOf: (id: string) => VizProduct | undefined,
  remember?: (ps: VizProduct[]) => void,
) {
  const ids = [...new Set(result?.designs.flatMap((d) => d.items.map((i) => i.productId)) ?? [])];
  const missing = ids.filter((id) => !productOf(id));
  const qs = useQueries({
    queries: missing.map((id) => ({
      queryKey: ['viz-product', id],
      queryFn: () => catalogService.product(id),
      retry: false,
    })),
  });
  const loaded = qs.flatMap((q) => {
    const p = q.data?.card ? toVizProduct(q.data.card) : null;
    return p ? [p] : [];
  });
  const loadedKey = loaded.map((p) => p.card.id).join();
  React.useEffect(() => {
    if (loaded.length) remember?.(loaded);
  }, [loadedKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const local = new Map(loaded.map((p) => [p.card.id, p]));
  return {
    get: (id: string) => productOf(id) ?? local.get(id),
    loading: qs.some((q) => q.isLoading),
  };
}

/**
 * The guided suggestion form and its results. Suggestions only ever name catalogue products: the server checks
 * every AI pick against the products it offered (or ranks by rules), and the label says which one answered.
 */
export function RecommendPanel({
  roomType,
  defaultSurfaces,
  areas,
  productOf,
  remember,
  onApply,
}: {
  roomType: RoomType;
  defaultSurfaces: Kind[];
  /** Tiled area per surface kind in sq.ft, read when the form is sent (for the budget and cost estimate). */
  areas: () => Partial<Record<Kind, number>>;
  productOf: (id: string) => VizProduct | undefined;
  remember?: (ps: VizProduct[]) => void;
  onApply: (picks: SuggestionPicks) => void;
}) {
  const t = useTranslations();
  const f = useFormat();
  const locale = useLocale();
  const pathname = usePathname();
  const { signedIn } = useSession();
  const [style, setStyle] = React.useState<StyleTag | ''>('');
  const [colours, setColours] = React.useState<TileColour[]>([]);
  const [budget, setBudget] = React.useState('');
  const [kinds, setKinds] = React.useState<Kind[]>(defaultSurfaces);
  const [text, setText] = React.useState('');
  const [three, setThree] = React.useState(false);

  const m = useMutation({ mutationFn: (b: RecommendInput) => visualizerService.recommend(b) });
  const products = useSuggestedProducts(m.data, productOf, remember);

  const budgetTaka = budget.trim() === '' ? null : Number(budget);
  const budgetOk =
    budgetTaka === null || (Number.isFinite(budgetTaka) && budgetTaka > 0 && budgetTaka <= 1e8);
  const valid = budgetOk && kinds.length > 0;

  if (!signedIn)
    return (
      <Button variant="secondary" asChild>
        <Link href={`/login?next=${encodeURIComponent(pathname)}`}>
          <Sparkles />
          {t('vizSuggest.signIn')}
        </Link>
      </Button>
    );

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    const a = areas();
    const areaSqft: RecommendInput['areaSqft'] = {};
    for (const k of kinds) {
      const v = a[k];
      if (v && v > 0) areaSqft[k] = Math.round(v * 10) / 10;
    }
    m.mutate({
      roomType,
      style: style || null,
      budget: budgetTaka === null ? null : Math.round(budgetTaka * 100),
      areaSqft,
      colours,
      surfaces: (['floor', 'wall'] as const).filter((k) => kinds.includes(k)),
      text: text.trim(),
      alternatives: three ? 3 : 1,
      locale: locale === 'bn' ? 'bn' : 'en',
    });
  };

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  return (
    <div className="space-y-4" data-testid="recommend-panel">
      <form className="space-y-3" onSubmit={submit} noValidate>
        <p className="text-sm text-text-muted">{t('vizSuggest.intro')}</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          <div>
            <Label htmlFor="rs-style">{t('vizSuggest.style')}</Label>
            <Select id="rs-style" value={style} onChange={(e) => setStyle(e.target.value as StyleTag | '')}>
              <option value="">{t('vizSuggest.anyStyle')}</option>
              {StyleTag.options.map((s) => (
                <option key={s} value={s}>
                  {t(`vizSuggest.styles.${s}`)}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="rs-budget">{t('vizSuggest.budget')}</Label>
            <Input
              id="rs-budget"
              type="number"
              inputMode="numeric"
              min={1}
              value={budget}
              aria-invalid={!budgetOk || undefined}
              aria-describedby={budgetOk ? undefined : 'rs-budget-error'}
              onChange={(e) => setBudget(e.target.value)}
            />
            {!budgetOk && (
              <p id="rs-budget-error" className="mt-1 text-sm text-danger">
                {t('vizSuggest.budgetInvalid')}
              </p>
            )}
          </div>
        </div>

        <fieldset>
          <legend className="mb-1 text-sm font-semibold">{t('vizSuggest.colours')}</legend>
          <div className="flex flex-wrap gap-2">
            {TileColour.options.map((c) => {
              const on = colours.includes(c);
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setColours(toggle(colours, c))}
                  className={cn(
                    'flex min-h-[36px] items-center gap-2 rounded-pill border px-3 text-sm max-md:min-h-[44px]',
                    on ? 'border-primary bg-primary-tint' : 'border-border',
                  )}
                >
                  <span
                    className="size-4 rounded-full border border-border"
                    style={{ background: SWATCH[c] }}
                    aria-hidden
                  />
                  {t(`vizSuggest.colourNames.${c}`)}
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-1 text-sm font-semibold">{t('vizSuggest.surfaces')}</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {(['floor', 'wall'] as const).map((k) => (
              <label key={k} className="flex min-h-[36px] items-center gap-2 text-sm">
                <Checkbox
                  checked={kinds.includes(k)}
                  onCheckedChange={() => setKinds(toggle(kinds, k))}
                  aria-label={k === 'floor' ? t('vizSuggest.floor') : t('vizSuggest.walls')}
                />
                {k === 'floor' ? t('vizSuggest.floor') : t('vizSuggest.walls')}
              </label>
            ))}
          </div>
          {kinds.length === 0 && <p className="mt-1 text-sm text-danger">{t('vizSuggest.pickSurface')}</p>}
        </fieldset>

        <div>
          <Label htmlFor="rs-note">{t('vizSuggest.note')}</Label>
          <Textarea
            id="rs-note"
            rows={2}
            maxLength={RECOMMEND_MAX_TEXT}
            value={text}
            placeholder={t('vizSuggest.notePlaceholder')}
            aria-describedby="rs-note-privacy"
            onChange={(e) => setText(e.target.value)}
          />
          <div className="mt-1 flex justify-between gap-3 text-xs text-text-muted">
            <p id="rs-note-privacy">{t('vizSuggest.notePrivacy')}</p>
            <span className="shrink-0" aria-hidden>
              {f.num(text.length)}/{f.num(RECOMMEND_MAX_TEXT)}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="rs-three" className="mb-0">
            {t('vizSuggest.three')}
          </Label>
          <Switch id="rs-three" checked={three} onCheckedChange={setThree} />
        </div>

        <Button type="submit" loading={m.isPending} disabled={!valid} data-testid="recommend-submit">
          <Wand2 />
          {t('vizSuggest.submit')}
        </Button>
      </form>

      <div aria-live="polite">
        {m.isError && (
          <Alert tone="error">
            {m.error instanceof ApiError && m.error.status === 429
              ? t('vizSuggest.tooMany')
              : t('vizSuggest.failed')}
          </Alert>
        )}
        {m.data && (
          <Results result={m.data} get={products.get} loading={products.loading} onApply={onApply} />
        )}
      </div>
    </div>
  );
}

function Results({
  result,
  get,
  loading,
  onApply,
}: {
  result: RecommendResult;
  get: (id: string) => VizProduct | undefined;
  loading: boolean;
  onApply: (picks: SuggestionPicks) => void;
}) {
  const t = useTranslations();
  const f = useFormat();
  if (result.designs.length === 0) return <Alert tone="info">{t('vizSuggest.none')}</Alert>;
  const ai = result.source === 'ai';
  return (
    <div className="space-y-3" data-testid="recommend-results" data-source={result.source}>
      <div className="space-y-1">
        <Badge tone={ai ? 'primary' : 'neutral'}>
          {ai && <Sparkles className="size-3.5" aria-hidden />}
          {ai ? t('vizSuggest.sourceAi') : t('vizSuggest.sourceRules')}
        </Badge>
        <p className="text-xs text-text-muted">
          {ai ? t('vizSuggest.sourceAiNote') : t('vizSuggest.sourceRulesNote')}
        </p>
      </div>
      <ol className="space-y-3">
        {result.designs.map((d, i) => {
          const picks = d.items.map((item) => ({ item, product: get(item.productId) }));
          const ready = picks.every((p) => p.product);
          return (
            <li key={i} className="rounded-card border border-border p-3" data-testid="recommend-design">
              {result.designs.length > 1 && (
                <h3 className="mb-2 text-sm font-semibold">{t('vizSuggest.design', { n: f.num(i + 1) })}</h3>
              )}
              <ul className="space-y-2">
                {picks.map(({ item, product }) => (
                  <li key={item.surface} className="text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">
                        {item.surface === 'floor' ? t('vizSuggest.floor') : t('vizSuggest.walls')}:
                      </span>
                      <span data-testid="recommend-product" data-surface={item.surface}>
                        {product ? f.tx(product.card.name) : '…'}
                      </span>
                      {product && <SourceBadge product={product} />}
                    </div>
                    {item.reason && <p className="mt-0.5 text-text-muted">{item.reason}</p>}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-sm">
                {d.estimatedCost !== null
                  ? t('vizSuggest.estimate', { amount: f.money(d.estimatedCost) })
                  : t('vizSuggest.noEstimate')}
              </p>
              {!ready && !loading && (
                <p className="mt-1 text-sm text-warning-fg">{t('vizSuggest.unavailable')}</p>
              )}
              <Button
                className="mt-2"
                size="sm"
                variant="secondary"
                disabled={!ready}
                loading={!ready && loading}
                data-testid="recommend-apply"
                onClick={() =>
                  onApply(
                    Object.fromEntries(
                      picks.map(({ item, product }) => [item.surface, product]),
                    ) as SuggestionPicks,
                  )
                }
              >
                {t('vizSuggest.apply')}
              </Button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
