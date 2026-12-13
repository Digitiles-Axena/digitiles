'use client';
import * as React from 'react';
import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Smartphone } from 'lucide-react';
import { isPhotoMode, type Design } from '@/contracts';
import { useFormat } from '@/hooks/use-format';
import { designService, uploadDesignImage } from '@/services/designs';
import { Link } from '@/i18n/navigation';
import { PageHeader } from '@/components/domain/blocks';
import { ListSkeleton } from '@/components/domain/states';
import { Button } from '@/components/ui/button';
import { Label, Select } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Alert, useToast } from '@/components/ui/feedback';
import {
  RENDER_MAX_SIDE,
  RENDER_QUALITY,
  productTotals,
  roomDesignInput,
  toDesignRoom,
  toDesignSurfaces,
  toRoomDesign,
} from '@/domain/designs';
import { canvasToBlob, whenReady } from '@/lib/canvas-image';
import { liveArEnabled } from '@/lib/live-ar';
import { preparePhoto, type PreparedPhoto } from '@/lib/photo-input';
import { MM_PER_FT } from '@/domain/calculator';
import {
  LIGHTING,
  ROOM_TYPES,
  SURFACE_IDS,
  WALLS,
  clampRoom,
  defaultDesign,
  surfaceQuantities,
  wallOf,
  wallSurface,
  type Lighting,
  type RoomDesign,
  type RoomType,
  type SurfaceId,
} from '@/domain/room';
import { looksFor, quantityProduct, suits, type VizProduct } from '@/components/visualizer/room/viz-products';
import {
  OpeningsEditor,
  Quantities,
  RoomForm,
  SourceBadge,
  SurfaceEditor,
  SurfacePicker,
  copyToAllWalls,
  useRoomName,
  type Unit,
} from '@/components/visualizer/room/room-panel';
import type { CameraPreset, FacesState, RoomCanvasHandle } from '@/components/visualizer/room/room-canvas';
import { PhotoMode } from '@/components/visualizer/photo/photo-mode';
import { useVizProducts, type VizProducts } from '@/components/visualizer/room/use-viz-products';
import { useTryEvents } from '@/components/visualizer/use-try-events';
import { RecommendPanel } from '@/components/visualizer/recommend/recommend-panel';
import { applyPicks, roomAreasSqft, suggestedSurfaces } from '@/components/visualizer/recommend/apply';
import {
  ConvertActions,
  SavePanel,
  ShareControls,
  type SaveRequest,
} from '@/components/visualizer/designs/design-actions';

const RoomCanvas = dynamic(() => import('@/components/visualizer/room/room-canvas'), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse bg-fill-subtle" aria-busy="true" />,
});

const PRESETS: CameraPreset[] = ['doorway', 'top', 'floor'];

function initialDesign(sp: URLSearchParams, p: VizProducts): RoomDesign {
  const typeParam = sp.get('room');
  const type: RoomType = (ROOM_TYPES as readonly string[]).includes(typeParam ?? '')
    ? (typeParam as RoomType)
    : 'living';
  const firstFor = (list: VizProduct[], id: SurfaceId) => list.find((x) => suits(x, id))?.card.id ?? null;
  const req = p.requested;
  const floorId =
    req && !p.requestedIsWall && suits(req, 'floor') ? req.card.id : firstFor(p.floorList, 'floor');
  const wallId = req && p.requestedIsWall ? req.card.id : firstFor(p.wallList, 'wall-0');
  const d = defaultDesign(type, floorId, wallId);
  const l = Number(sp.get('l'));
  const w = Number(sp.get('w'));
  if (l > 0 && w > 0) d.room = clampRoom({ ...d.room, lengthMm: l * MM_PER_FT, widthMm: w * MM_PER_FT });
  // A wall product that was asked for should be visible even in rooms whose walls are normally painted.
  if (req && p.requestedIsWall && !d.surfaces['wall-0'].productId) {
    for (const id of SURFACE_IDS)
      if (id !== 'floor') d.surfaces[id] = { ...d.surfaces[id], productId: req.card.id };
  }
  return d;
}

type Mode = 'room' | 'photo';

/** The two ways to visualize: a 3D room from measurements, or tiles on the customer's own photo. */
function Visualizer() {
  const t = useTranslations();
  const sp = useSearchParams();
  // Read once: saving puts ?design= in the address without reloading the design.
  const [designId] = React.useState(() => sp.get('design'));
  const savedQ = useQuery({
    queryKey: ['design', designId],
    queryFn: () => designService.get(designId!),
    enabled: !!designId,
    retry: false,
    staleTime: Infinity,
  });
  const saved = savedQ.data ?? null;
  const [mode, setMode] = React.useState<Mode | null>(() =>
    designId ? null : sp.get('mode') === 'photo' ? 'photo' : 'room',
  );
  React.useEffect(() => {
    if (saved && mode === null) setMode(isPhotoMode(saved.mode) ? 'photo' : 'room');
  }, [saved, mode]);
  if (designId && savedQ.isError)
    return (
      <Alert tone="error">
        {t('vizDesigns.openFailed')}{' '}
        <Link href="/visualizer" className="font-semibold underline">
          {t('vizDesigns.startNew')}
        </Link>
      </Alert>
    );
  if (mode === null) return <ListSkeleton />;
  // A design opens in its own mode; the other tab starts a new design.
  const savedFor = (m: Mode) => (saved && isPhotoMode(saved.mode) === (m === 'photo') ? saved : null);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Tabs value={mode} onValueChange={(v) => setMode(v as Mode)}>
          <TabsList aria-label={t('vizPhoto.modeLabel')}>
            <TabsTrigger value="room">{t('vizPhoto.modes.room')}</TabsTrigger>
            <TabsTrigger value="photo">{t('vizPhoto.modes.photo')}</TabsTrigger>
          </TabsList>
        </Tabs>
        {/* Live AR is its own page (an immersive session); it checks the device and falls back to photo mode. */}
        {liveArEnabled() && (
          <Button variant="secondary" size="sm" asChild>
            <Link href={arHref(sp)} data-testid="mode-ar">
              <Smartphone />
              {t('vizPhoto.modes.ar')}
            </Link>
          </Button>
        )}
      </div>
      {mode === 'room' ? (
        <RoomMode saved={savedFor('room')} />
      ) : (
        <PhotoModeLoader saved={savedFor('photo')} />
      )}
    </div>
  );
}

/** The live AR page, keeping the product and room asked for. */
function arHref(sp: URLSearchParams): string {
  const q = new URLSearchParams();
  for (const k of ['product', 'room']) {
    const v = sp.get(k);
    if (v) q.set(k, v);
  }
  return q.size ? `/visualizer/ar?${q}` : '/visualizer/ar';
}

/** Puts the saved design in the address, so a reload or bookmark opens it again. */
function rememberDesign(id: string) {
  const url = new URL(window.location.href);
  url.searchParams.set('design', id);
  window.history.replaceState(window.history.state, '', url);
}

const designProductIds = (d: Design | null) =>
  d ? d.surfaces.flatMap((s) => (s.productId ? [s.productId] : [])) : [];

/** The saved design's photo, prepared again (shading, size) as when it was first chosen. */
function useSavedPhoto(saved: Design | null) {
  return useQuery({
    queryKey: ['design-photo', saved?.id],
    enabled: !!saved?.photo,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    queryFn: async (): Promise<PreparedPhoto> => {
      const res = await fetch(saved!.photo!.url);
      if (!res.ok) throw new Error(`photo ${res.status}`);
      const blob = await res.blob();
      return preparePhoto(new File([blob], 'room.jpg', { type: blob.type || 'image/jpeg' }));
    },
  });
}

function PhotoModeLoader({ saved }: { saved: Design | null }) {
  const t = useTranslations();
  const sp = useSearchParams();
  const products = useVizProducts(sp.get('product'), designProductIds(saved));
  const photo = useSavedPhoto(saved);
  if (products.error) return <Alert tone="error">{t('states.error')}</Alert>;
  if (saved && photo.isError) return <Alert tone="error">{t('vizDesigns.photoFailed')}</Alert>;
  if (!products.ready || (saved && !photo.data)) return <ListSkeleton />;
  const typeParam = sp.get('room');
  const type: RoomType = (ROOM_TYPES as readonly string[]).includes(typeParam ?? '')
    ? (typeParam as RoomType)
    : 'living';
  const req = products.requested;
  const floorId =
    req && !products.requestedIsWall && suits(req, 'floor')
      ? req.card.id
      : (products.floorList.find((x) => suits(x, 'floor'))?.card.id ?? null);
  const l = Number(sp.get('l'));
  return (
    <PhotoMode
      products={products}
      roomType={saved?.roomType ?? type}
      initialFloorId={floorId}
      autoProductIds={!saved && floorId && floorId !== req?.card.id ? [floorId] : []}
      initialWallId={req && products.requestedIsWall ? req.card.id : null}
      knownLengthMm={l > 0 ? l * MM_PER_FT : null}
      saved={saved}
      savedPhoto={photo.data ?? null}
      onSavedChange={(d) => rememberDesign(d.id)}
    />
  );
}

function RoomMode({ saved: initialSaved }: { saved: Design | null }) {
  const t = useTranslations();
  const f = useFormat();
  const toast = useToast();
  const sp = useSearchParams();
  const roomName = useRoomName();
  const products = useVizProducts(sp.get('product'), designProductIds(initialSaved));
  const [design, setDesign] = React.useState<RoomDesign | null>(() =>
    initialSaved ? toRoomDesign(initialSaved.room, initialSaved.surfaces) : null,
  );
  const [saved, setSaved] = React.useState<Design | null>(initialSaved);
  const canvasRef = React.useRef<RoomCanvasHandle>(null);
  const [unit, setUnit] = React.useState<Unit>('ft');
  const [selected, setSelected] = React.useState<SurfaceId>('floor');
  const [view, setView] = React.useState<'2d' | '3d'>(sp.get('mode') === '2d' ? '2d' : '3d');
  const [preset, setPreset] = React.useState<CameraPreset>('doorway');
  const [nonce, setNonce] = React.useState(0);
  const [faces, setFaces] = React.useState<Record<string, FacesState>>({});

  // Products the room started with by itself (not asked for): not counted as tried.
  const [autoIds, setAutoIds] = React.useState<ReadonlySet<string>>(() => new Set());
  React.useEffect(() => {
    if (design || !products.ready) return;
    const d = initialDesign(sp, products);
    const requested = products.requested?.card.id;
    setAutoIds(
      new Set(SURFACE_IDS.flatMap((id) => d.surfaces[id].productId ?? []).filter((id) => id !== requested)),
    );
    setDesign(d);
  }, [design, products, sp]);
  useTryEvents(design ? SURFACE_IDS.map((id) => design.surfaces[id].productId) : [], !!design, autoIds);

  const onFaces = React.useCallback(
    (key: string, state: FacesState) => setFaces((m) => (m[key] === state ? m : { ...m, [key]: state })),
    [],
  );
  const looks = React.useMemo(
    () => (design ? looksFor(design, products.productOf) : null),
    [design, products],
  );
  const paints = React.useMemo(
    () =>
      design
        ? (Object.fromEntries(SURFACE_IDS.map((id) => [id, design.surfaces[id].paint])) as Record<
            SurfaceId,
            string
          >)
        : null,
    [design],
  );
  const rows = React.useMemo(
    () =>
      design
        ? surfaceQuantities(design, (id) => {
            const p = products.productOf(id);
            return p && quantityProduct(p);
          })
        : [],
    [design, products],
  );

  if (products.error) return <Alert tone="error">{t('states.error')}</Alert>;
  if (!design || !looks || !paints || !products.ready) return <ListSkeleton />;

  const onSave = async ({ title, asNew }: SaveRequest): Promise<Design> => {
    const canvas = await whenReady(() => canvasRef.current?.capture(RENDER_MAX_SIDE));
    if (!canvas) throw new Error('render');
    const thumbKey = await uploadDesignImage('thumb', await canvasToBlob(canvas, RENDER_QUALITY));
    if (saved && !asNew)
      return designService.update(saved.id, {
        title,
        room: toDesignRoom(design),
        surfaces: toDesignSurfaces(design, rows),
        thumbKey,
      });
    return designService.create(roomDesignInput(title, design, rows, thumbKey));
  };

  const surfaceName = (id: SurfaceId) => t(`viz3d.surfaces.${id}`);
  const sel = design.surfaces[selected];
  const selProduct = sel.productId ? products.productOf(sel.productId) : undefined;
  const selFacesKey = looks[selected]?.source.key;
  const setSurface = (id: SurfaceId) => (s: RoomDesign['surfaces'][SurfaceId]) =>
    setDesign({ ...design, surfaces: { ...design.surfaces, [id]: s } });
  const preferredWall = wallOf(selected) ?? 0;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Tabs value={view} onValueChange={(v) => setView(v as '2d' | '3d')}>
            <TabsList>
              <TabsTrigger value="2d">2D</TabsTrigger>
              <TabsTrigger value="3d">3D</TabsTrigger>
            </TabsList>
          </Tabs>
          {view === '3d' && (
            <div className="flex flex-wrap gap-1" role="group" aria-label={t('viz3d.cameras.label')}>
              {PRESETS.map((p) => (
                <Button
                  key={p}
                  size="sm"
                  variant={preset === p ? 'soft' : 'ghost'}
                  aria-pressed={preset === p}
                  onClick={() => {
                    setPreset(p);
                    setNonce((n) => n + 1);
                  }}
                >
                  {t(`viz3d.cameras.${p}`)}
                </Button>
              ))}
            </div>
          )}
          <div className="ml-auto flex items-center gap-2">
            <Label htmlFor="v-light" className="mb-0 text-sm">
              {t('viz3d.lighting')}
            </Label>
            <Select
              id="v-light"
              className="w-auto"
              value={design.lighting}
              onChange={(e) => setDesign({ ...design, lighting: e.target.value as Lighting })}
            >
              {LIGHTING.map((l) => (
                <option key={l} value={l}>
                  {t(`viz3d.lights.${l}`)}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div
          className="relative mt-3 aspect-[4/3] w-full overflow-hidden rounded-card border border-border bg-fill-warm lg:aspect-auto lg:h-[560px]"
          data-testid="viz-canvas"
          role="region"
          aria-label={
            view === '3d'
              ? t('viz3d.canvasLabel')
              : t('viz3d.canvas2dLabel', { surface: surfaceName(selected) })
          }
        >
          <RoomCanvas
            room={design.room}
            looks={looks}
            paints={paints}
            lighting={design.lighting}
            view={view}
            focus={selected}
            preset={preset}
            presetNonce={nonce}
            onSelect={setSelected}
            onFaces={onFaces}
            handle={canvasRef}
            fallback={
              <div className="grid size-full place-items-center p-6 text-center text-sm text-text-muted">
                {t('viz3d.noWebgl')}
              </div>
            }
          />
          {selProduct && (
            <div className="pointer-events-none absolute left-2 top-2">
              <SourceBadge product={selProduct} />
            </div>
          )}
        </div>
        {selFacesKey && faces[selFacesKey] === 'error' && (
          <Alert tone="error" className="mt-2">
            {t('viz3d.facesError')}
          </Alert>
        )}
        <p className="mt-2 text-sm text-text-muted">
          {view === '3d' && <>{t('viz3d.tapHint')} </>}
          {t('viz.disclaimer')}
        </p>
        <section className="sr-only" aria-label={t('viz3d.summaryTitle')}>
          <ul>
            {SURFACE_IDS.map((id) => {
              const s = design.surfaces[id];
              const p = s.productId ? products.productOf(s.productId) : undefined;
              return (
                <li key={id}>
                  {p
                    ? t('viz3d.summaryTiled', {
                        surface: surfaceName(id),
                        product: f.tx(p.card.name),
                        pattern: t(`viz3d.patterns.${s.pattern}`),
                      })
                    : t('viz3d.summaryPainted', { surface: surfaceName(id) })}
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <div className="space-y-4">
        <div className="card space-y-4 p-4">
          <RoomForm
            room={design.room}
            unit={unit}
            onUnit={setUnit}
            onRoom={(room) => setDesign({ ...design, room: clampRoom(room) })}
          />
        </div>

        <div className="card space-y-4 p-4">
          <SurfacePicker value={selected} onChange={setSelected} />
          <SurfaceEditor
            key={selected}
            id={selected}
            design={design}
            unit={unit}
            floorProducts={products.floorList}
            wallProducts={products.wallList}
            productOf={products.productOf}
            onChange={setSurface(selected)}
            onAllWalls={() => {
              setDesign(copyToAllWalls(design, selected));
              toast({ tone: 'success', title: t('viz3d.appliedAllWalls') });
            }}
          />
        </div>

        <div className="card space-y-3 p-4">
          <h2 className="font-semibold">{t('vizSuggest.title')}</h2>
          <RecommendPanel
            roomType={design.room.type}
            defaultSurfaces={suggestedSurfaces(design.room.type)}
            areas={() => roomAreasSqft(design)}
            productOf={products.productOf}
            remember={products.remember}
            onApply={(picks) => {
              setDesign(applyPicks(design, picks, WALLS.map(wallSurface)));
              toast({ tone: 'success', title: t('vizSuggest.applied') });
            }}
          />
        </div>

        <details className="card p-4">
          <summary className="cursor-pointer font-semibold">{t('viz3d.openings')}</summary>
          <div className="mt-3">
            <OpeningsEditor
              room={design.room}
              unit={unit}
              preferredWall={preferredWall}
              onRoom={(room) => setDesign({ ...design, room })}
            />
          </div>
        </details>

        <div className="card space-y-3 p-4">
          <h2 className="font-semibold">{t('viz3d.estimateTitle')}</h2>
          <Quantities rows={rows} productOf={products.productOf} />
          <ConvertActions totals={productTotals(toDesignSurfaces(design, rows))} title={saved?.title} />
        </div>

        <div className="card space-y-3 p-4">
          <h2 className="font-semibold">{t('vizDesigns.saveTitle')}</h2>
          <SavePanel
            saved={saved}
            defaultTitle={t('vizDesigns.defaultTitle', { room: roomName(design.room.type) })}
            ready={rows.length > 0}
            notReadyHint={t('vizDesigns.roomNotReady')}
            onSave={onSave}
            onSaved={(d) => {
              setSaved(d);
              rememberDesign(d.id);
            }}
          />
          {saved && (
            <ShareControls
              designId={saved.id}
              shareUrl={saved.shareUrl}
              productIds={saved.surfaces.map((x) => x.productId)}
              onChange={(shareUrl) => setSaved({ ...saved, shareUrl })}
            />
          )}
        </div>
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
