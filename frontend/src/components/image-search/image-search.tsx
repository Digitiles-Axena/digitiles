'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Camera, ImageUp, Loader2 } from 'lucide-react';
import type { ProductCard as Card } from '@/contracts';
import { UPLOAD_LIMITS } from '@/contracts/forms';
import { useProducts } from '@/hooks/use-api';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { decodePhoto, lookOfPhoto, quickLooks, withTextures, type Frame } from '@/lib/image-look';
import {
  nameColour,
  namePattern,
  rankLooks,
  type Look,
  type LookCandidate,
  type RankedLook,
} from '@/domain/image-match';
import { ProductCard } from '@/components/domain/product-card';
import { Alert } from '@/components/ui/feedback';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { FrameEditor, initialFrame } from './frame-editor';

type Surface = 'all' | 'floor' | 'wall';
type Photo = { url: string; bitmap: ImageBitmap };

/** Product textures re-checked per search: the best-ranked textured products on their quick look. */
const TEXTURE_CHECKS = 24;
const RESULTS = 12;
/** Above this colour difference for the best result, the page says nothing is close. */
const CLOSE_COLOUR = 15;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function ImageSearch() {
  const t = useTranslations();
  const [photo, setPhoto] = React.useState<Photo | null>(null);
  const [frame, setFrame] = React.useState<Frame | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [surface, setSurface] = React.useState<Surface>('all');
  const [inStock, setInStock] = React.useState(false);
  const [dragOver, setDragOver] = React.useState(false);
  const take = React.useRef<HTMLInputElement>(null);
  const choose = React.useRef<HTMLInputElement>(null);

  const floor = useProducts({ pageSize: 100, category: 'floor-tiles' });
  const wall = useProducts({ pageSize: 100, category: 'wall-tiles' });

  React.useEffect(
    () => () => {
      if (photo) {
        URL.revokeObjectURL(photo.url);
        photo.bitmap.close();
      }
    },
    [photo],
  );

  const onFile = async (file?: File) => {
    setError(null);
    if (!file) return;
    if (!TYPES.includes(file.type)) return setError(t('upload.badType'));
    if (file.size > UPLOAD_LIMITS.maxBytes) return setError(t('upload.tooLarge'));
    try {
      const bitmap = await decodePhoto(file);
      setPhoto({ url: URL.createObjectURL(file), bitmap });
      setFrame(initialFrame(bitmap.width, bitmap.height));
    } catch {
      setError(t('imageSearch.unreadable'));
    }
  };

  /* ---------- The customer's tile ---------- */

  const [query, setQuery] = React.useState<Look | null>(null);
  React.useEffect(() => {
    if (!photo || !frame) return setQuery(null);
    const id = setTimeout(() => setQuery(lookOfPhoto(photo.bitmap, frame)), 120);
    return () => clearTimeout(id);
  }, [photo, frame]);

  /* ---------- Catalogue looks (once per product list) ---------- */

  const cards = React.useMemo(() => {
    const m = new Map<string, Card>();
    for (const c of [...(floor.data?.items ?? []), ...(wall.data?.items ?? [])]) m.set(c.id, c);
    return [...m.values()];
  }, [floor.data, wall.data]);
  const surfaceOf = React.useMemo(() => {
    const m = new Map<string, Set<Surface>>();
    const add = (items: Card[] | undefined, s: Surface) =>
      items?.forEach((c) => m.set(c.id, new Set([...(m.get(c.id) ?? []), s])));
    add(floor.data?.items, 'floor');
    add(wall.data?.items, 'wall');
    return m;
  }, [floor.data, wall.data]);

  const [quick, setQuick] = React.useState<{ candidates: LookCandidate<Card>[]; skipped: number } | null>(
    null,
  );
  const [progress, setProgress] = React.useState(0);
  const wanted = !!photo && cards.length > 0;
  React.useEffect(() => {
    if (!wanted) return;
    const ac = new AbortController();
    setQuick(null);
    void quickLooks(cards, setProgress, ac.signal).then((r) => {
      if (!ac.signal.aborted) setQuick(r);
    });
    return () => ac.abort();
  }, [cards, wanted]);

  // Texture looks found so far (by product id), and the products already tried. A texture does not depend on the
  // framing, so downloads started for one square keep going when it moves; leaving the page cancels them.
  const [textures, setTextures] = React.useState<Map<string, Look>>(() => new Map());
  const tried = React.useRef(new Set<string>());
  const [pending, setPending] = React.useState(0);
  const leaving = React.useRef(new AbortController());
  React.useEffect(() => {
    const ac = new AbortController();
    leaving.current = ac;
    return () => ac.abort();
  }, []);

  const candidates = React.useMemo(() => {
    if (!quick) return [];
    const byId = new Map(quick.candidates.map((c) => [c.item.id, c]));
    for (const c of cards) {
      const look = textures.get(c.id);
      if (look) byId.set(c.id, { item: c, look, source: 'texture' });
    }
    return [...byId.values()].filter(
      (c) => (surface === 'all' || surfaceOf.get(c.item.id)?.has(surface)) && (!inStock || c.item.inStock),
    );
  }, [quick, textures, cards, surface, inStock, surfaceOf]);

  // Re-check the best textured products against their real texture.
  React.useEffect(() => {
    if (!query || !quick) return;
    const order = rankLooks(query, quick.candidates, quick.candidates.length).map((r) => r.item);
    const ranked = new Set(order.map((c) => c.id));
    const queue = [...order, ...cards.filter((c) => !ranked.has(c.id))]
      .filter((c) => c.visualizer?.faces[0] && !tried.current.has(c.id))
      .slice(0, TEXTURE_CHECKS);
    if (queue.length === 0) return;
    queue.forEach((c) => tried.current.add(c.id));
    const signal = leaving.current.signal;
    setPending((n) => n + 1);
    void withTextures(queue, TEXTURE_CHECKS, signal).then((found) => {
      if (signal.aborted) return;
      setPending((n) => n - 1);
      if (found.size) setTextures((old) => new Map([...old, ...found]));
    });
  }, [query, quick, cards]);

  const results: RankedLook<Card>[] = React.useMemo(
    () => (query ? rankLooks(query, candidates, RESULTS) : []),
    [query, candidates],
  );

  /* ---------- Render ---------- */

  const listError = floor.isError && wall.isError;
  const loadingList = floor.isLoading || wall.isLoading;
  const inputs = (
    <>
      <input
        ref={take}
        type="file"
        accept={TYPES.join(',')}
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => void onFile(e.target.files?.[0])}
      />
      <input
        ref={choose}
        type="file"
        accept={TYPES.join(',')}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        data-testid="image-search-file"
        onChange={(e) => void onFile(e.target.files?.[0])}
      />
    </>
  );
  const pickButtons = (align: 'center' | 'start') => (
    <div className={cn('flex flex-wrap gap-2', align === 'center' && 'justify-center')}>
      <Button onClick={() => take.current?.click()}>
        <Camera />
        {t('imageSearch.take')}
      </Button>
      <Button variant="secondary" onClick={() => choose.current?.click()}>
        <ImageUp />
        {photo ? t('imageSearch.another') : t('imageSearch.choose')}
      </Button>
    </div>
  );

  return (
    <div className="space-y-6">
      {inputs}
      {!photo ? (
        <div
          className={cn(
            'card flex flex-col items-center gap-3 border-dashed p-8 text-center md:p-10',
            dragOver && 'border-primary bg-primary-tint',
          )}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            void onFile(e.dataTransfer.files?.[0]);
          }}
        >
          <ImageUp className="size-10 text-primary" aria-hidden />
          {pickButtons('center')}
          <span className="text-sm text-text-muted">{t('imageSearch.drop')}</span>
          <span className="max-w-md text-sm text-text-muted">{t('imageSearch.limits')}</span>
        </div>
      ) : null}
      {error && <Alert tone="error">{error}</Alert>}

      {photo && frame && (
        <div className="grid gap-6 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section className="space-y-2" aria-labelledby="is-frame">
            <h2 id="is-frame" className="text-base font-semibold">
              {t('imageSearch.frameTitle')}
            </h2>
            <p className="text-sm text-text-muted">{t('imageSearch.frameHelp')}</p>
            <FrameEditor
              url={photo.url}
              width={photo.bitmap.width}
              height={photo.bitmap.height}
              frame={frame}
              onChange={setFrame}
            />
          </section>
          <section className="space-y-4" aria-labelledby="is-tile">
            <div className="card space-y-2 p-4">
              <h2 id="is-tile" className="text-base font-semibold">
                {t('imageSearch.yourTile')}
              </h2>
              {query ? <QueryLook look={query} /> : <Loader2 className="size-5 animate-spin" aria-hidden />}
            </div>
            <div className="space-y-3">
              <div role="group" aria-label={t('imageSearch.surface')} className="flex flex-wrap gap-2">
                {(['all', 'floor', 'wall'] as const).map((s) => (
                  <Button
                    key={s}
                    size="sm"
                    variant={surface === s ? 'primary' : 'secondary'}
                    aria-pressed={surface === s}
                    onClick={() => setSurface(s)}
                  >
                    {t(`imageSearch.${s}`)}
                  </Button>
                ))}
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={inStock} onCheckedChange={(v) => setInStock(v === true)} />
                {t('imageSearch.inStock')}
              </label>
            </div>
            {pickButtons('start')}
            <p className="text-xs text-text-muted">{t('imageSearch.limits')}</p>
          </section>
        </div>
      )}

      {photo && (
        <section className="space-y-4" aria-labelledby="is-results" data-testid="image-search-results">
          <h2 id="is-results" className="text-lg font-semibold">
            {t('imageSearch.results')}
          </h2>
          <Alert tone="info">{t('imageSearch.disclaimer')}</Alert>
          <div role="status" className="text-sm text-text-muted">
            {listError
              ? null
              : loadingList || !quick
                ? t('imageSearch.comparing', { done: Math.min(progress, cards.length), total: cards.length })
                : pending > 0
                  ? t('imageSearch.checkingPhotos')
                  : null}
          </div>
          {listError && <Alert tone="error">{t('imageSearch.loadError')}</Alert>}
          {quick && query && results.length === 0 && <p className="text-sm">{t('imageSearch.noResults')}</p>}
          {quick && query && results[0] && results[0].colour > CLOSE_COLOUR && (
            <Alert tone="warning">{t('imageSearch.noneClose')}</Alert>
          )}
          {results.length > 0 && (
            <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {results.map((r) => (
                <li key={r.item.id} className="flex flex-col gap-1.5" data-testid="image-search-result">
                  <ProductCard p={r.item} />
                  <div className="flex flex-wrap gap-1">
                    {r.similarColour && <Chip>{t('imageSearch.similarColour')}</Chip>}
                    {r.similarPattern && <Chip>{t('imageSearch.similarPattern')}</Chip>}
                  </div>
                  <p className="text-xs text-text-muted">{t(`imageSearch.source.${r.source}`)}</p>
                </li>
              ))}
            </ul>
          )}
          {quick && quick.skipped > 0 && (
            <p className="text-xs text-text-muted">
              {t('imageSearch.notCompared', { count: quick.skipped })}
            </p>
          )}
          <Button asChild variant="secondary">
            <Link href="/marketplace">{t('imageSearch.browse')}</Link>
          </Button>
        </section>
      )}
    </div>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-pill bg-primary-tint px-2 py-0.5 text-xs font-medium text-primary-on-tint">
      {children}
    </span>
  );
}

/** The customer's tile in words, with its main colours. */
function QueryLook({ look }: { look: Look }) {
  const t = useTranslations();
  const main = nameColour(look.colours[0]!.lab);
  const colour = main.tone
    ? t('imageSearch.colourTone', {
        tone: t(`imageSearch.tone.${main.tone}`),
        colour: t(`imageSearch.colour.${main.colour}`),
      })
    : t(`imageSearch.colour.${main.colour}`);
  return (
    <div className="flex items-center gap-3">
      <div className="flex shrink-0 overflow-hidden rounded-ctl border border-border" aria-hidden>
        {look.colours.map((c) => (
          <span
            key={c.hex}
            className="h-8"
            style={{ background: c.hex, width: `${Math.max(12, c.weight * 64)}px` }}
          />
        ))}
      </div>
      <p className="text-sm" data-testid="image-search-query">
        {t('imageSearch.describe', { colour, pattern: t(`imageSearch.pattern.${namePattern(look)}`) })}
      </p>
    </div>
  );
}
