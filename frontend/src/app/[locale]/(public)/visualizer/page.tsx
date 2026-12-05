'use client';
import * as React from 'react';
import { Suspense } from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { RotateCw, Save, Share2, Smartphone } from 'lucide-react';
import { useProducts } from '@/hooks/use-api';
import { useFormat } from '@/hooks/use-format';
import { useSession } from '@/hooks/use-session';
import { vizService } from '@/services/commerce';
import { Link, usePathname } from '@/i18n/navigation';
import { PageHeader } from '@/components/domain/blocks';
import { TileSwatch } from '@/components/domain/tile-swatch';
import { ListSkeleton } from '@/components/domain/states';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Alert, useToast } from '@/components/ui/feedback';
import { calculate, parseTileSize, defaultWastage } from '@/domain/calculator';
import { cn } from '@/lib/utils';

const ROOMS = ['bathroom', 'kitchen', 'living', 'bedroom', 'balcony'] as const;
const GROUT = { white: '#FFFFFF', grey: '#9EA3A9', black: '#2B2F36' } as const;

function Visualizer() {
  const t = useTranslations();
  const f = useFormat();
  const toast = useToast();
  const sp = useSearchParams();
  const pathname = usePathname();
  const { signedIn } = useSession();
  const products = useProducts({ pageSize: 30, category: 'floor-tiles' });
  const [mode, setMode] = React.useState<'2d' | '3d'>(sp.get('mode') === '3d' ? '3d' : '2d');
  const [room, setRoom] = React.useState<(typeof ROOMS)[number]>('living');
  const [productId, setProductId] = React.useState(sp.get('product') ?? '');
  const [len, setLen] = React.useState(12);
  const [wid, setWid] = React.useState(10);
  const [grout, setGrout] = React.useState<keyof typeof GROUT>('grey');
  const [rotation, setRotation] = React.useState(0);
  const [scale, setScale] = React.useState(1);
  const items = products.data?.items ?? [];
  const p = items.find((x) => x.id === productId) ?? items[0];
  const size = p ? parseTileSize(p.size) : null;
  const est =
    p && size && len > 0 && wid > 0
      ? calculate({
          unit: 'ft',
          length: len,
          width: wid,
          deductions: 0,
          tileWidthMm: size.w,
          tileLengthMm: size.l,
          piecesPerBox: Math.max(1, Math.round(p.coveragePerBoxSqft / ((size.w / 304.8) * (size.l / 304.8)))),
          wastagePct: defaultWastage('straight'),
        })
      : null;
  const save = useMutation({
    mutationFn: () =>
      vizService.save({ room, lengthFt: len, widthFt: wid, productId: p!.id, mode, grout, rotation, scale }),
  });
  if (products.isLoading) return <ListSkeleton />;
  const tilePx = size ? Math.max(14, (size.w / 304.8) * 22 * scale) : 30;
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div>
        <Tabs value={mode} onValueChange={(v) => setMode(v as '2d' | '3d')}>
          <TabsList>
            <TabsTrigger value="2d">2D</TabsTrigger>
            <TabsTrigger value="3d">3D</TabsTrigger>
          </TabsList>
        </Tabs>
        <div
          className="mt-3 overflow-hidden rounded-card border border-border bg-fill-warm"
          style={{ perspective: mode === '3d' ? '900px' : undefined }}
          data-testid="viz-canvas"
        >
          <div
            className={cn('relative mx-auto aspect-[4/3] w-full transition-transform duration-500')}
            style={
              mode === '3d'
                ? { transform: 'rotateX(55deg) scale(0.9)', transformOrigin: '50% 80%' }
                : undefined
            }
          >
            {p && (
              <div className="absolute inset-0" style={{ transform: `rotate(${rotation}deg) scale(1.5)` }}>
                <TileSwatch swatch={p.swatch} seed={p.id} tileSize={tilePx} grout key={`${grout}`} />
              </div>
            )}
            <div
              className="pointer-events-none absolute inset-0"
              style={{ boxShadow: `inset 0 0 0 1px ${GROUT[grout]}` }}
            />
          </div>
          {mode === '3d' && (
            <div className="h-10 bg-gradient-to-b from-fill-subtle to-transparent" aria-hidden />
          )}
        </div>
        <p className="mt-2 text-sm text-text-muted">{t('viz.disclaimer')}</p>
      </div>
      <div className="card space-y-4 p-4">
        <div>
          <Label htmlFor="v-room">{t('viz.room')}</Label>
          <Select id="v-room" value={room} onChange={(e) => setRoom(e.target.value as typeof room)}>
            {ROOMS.map((r) => (
              <option key={r} value={r}>
                {t(`taxonomy.space.${r}`)}
              </option>
            ))}
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label htmlFor="v-len">{t('viz.length')}</Label>
            <Input
              id="v-len"
              type="number"
              min={1}
              value={len}
              onChange={(e) => setLen(Number(e.target.value))}
            />
          </div>
          <div>
            <Label htmlFor="v-wid">{t('viz.width')}</Label>
            <Input
              id="v-wid"
              type="number"
              min={1}
              value={wid}
              onChange={(e) => setWid(Number(e.target.value))}
            />
          </div>
        </div>
        <div>
          <Label htmlFor="v-tile">{t('viz.tile')}</Label>
          <Select id="v-tile" value={p?.id ?? ''} onChange={(e) => setProductId(e.target.value)}>
            {items.map((x) => (
              <option key={x.id} value={x.id}>
                {f.tx(x.name)} ({f.digits(x.size)})
              </option>
            ))}
          </Select>
        </div>
        <fieldset>
          <legend className="mb-1 text-sm font-semibold">{t('viz.grout')}</legend>
          <div className="flex gap-2">
            {(Object.keys(GROUT) as (keyof typeof GROUT)[]).map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={grout === g}
                onClick={() => setGrout(g)}
                className={cn(
                  'flex min-h-[36px] items-center gap-2 rounded-pill border px-3 text-sm',
                  grout === g ? 'border-primary bg-primary-tint' : 'border-border',
                )}
              >
                <span
                  className="size-4 rounded-full border border-border"
                  style={{ background: GROUT[g] }}
                  aria-hidden
                />
                {t(`viz.grouts.${g}`)}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setRotation((r) => (r + 45) % 180)}>
            <RotateCw />
            {t('viz.rotate')}
          </Button>
          <Label htmlFor="v-scale" className="ml-auto">
            {t('viz.scale')}
          </Label>
          <input
            id="v-scale"
            type="range"
            min={0.6}
            max={1.8}
            step={0.1}
            value={scale}
            onChange={(e) => setScale(Number(e.target.value))}
            className="w-24 accent-[rgb(var(--primary))]"
          />
        </div>
        {est && p && (
          <div className="rounded-ctl bg-fill-subtle p-3 text-sm" aria-live="polite">
            {t('viz.estimate', {
              area: f.num(est.netAreaSqft),
              boxes: f.num(Math.ceil(est.areaWithWastageSqft / p.coveragePerBoxSqft)),
              cost: f.money(Math.ceil(est.areaWithWastageSqft / p.coveragePerBoxSqft) * p.pricePerBox),
            })}
          </div>
        )}
        <div className="grid gap-2">
          {p && (
            <Button asChild>
              <Link href={`/rfq/new?product=${p.id}&qty=${Math.ceil(len * wid)}&unit=sqft`}>
                {t('product.requestQuote')}
              </Link>
            </Button>
          )}
          {signedIn ? (
            <Button
              variant="secondary"
              loading={save.isPending}
              onClick={() =>
                save.mutate(undefined, { onSuccess: () => toast({ tone: 'success', title: t('viz.saved') }) })
              }
            >
              <Save />
              {t('viz.save')}
            </Button>
          ) : (
            <Button variant="secondary" asChild>
              <Link href={`/login?next=${encodeURIComponent(pathname)}`}>
                <Save />
                {t('viz.signInToSave')}
              </Link>
            </Button>
          )}
          {save.data && (
            <Button
              variant="ghost"
              onClick={() => {
                void navigator.clipboard?.writeText(window.location.origin + save.data.shareUrl);
                toast({ tone: 'success', title: t('viz.linkCopied') });
              }}
            >
              <Share2 />
              {t('viz.share')}
            </Button>
          )}
          <Button variant="ghost" asChild>
            <Link href="/visualizer/ar">
              <Smartphone />
              {t('viz.tryAr')}
            </Link>
          </Button>
        </div>
        {save.isError && <Alert tone="error">{t('states.error')}</Alert>}
      </div>
    </div>
  );
}

export default function VisualizerPage() {
  const t = useTranslations();
  return (
    <div className="container pb-20 pt-6">
      <PageHeader
        title={t('viz.title')}
        subtitle={t('viz.subtitle')}
        crumbs={[{ label: t('nav.home'), href: '/' }, { label: t('viz.title') }]}
      />
      <Suspense fallback={<ListSkeleton />}>
        <Visualizer />
      </Suspense>
    </div>
  );
}
