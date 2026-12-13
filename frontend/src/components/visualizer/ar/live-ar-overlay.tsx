'use client';
/**
 * The controls shown on top of the camera during a live AR session (WebXR `dom-overlay`). Taps on the camera view
 * mark the floor (the session's `select`); taps on these controls do not (`beforexrselect` is cancelled for them).
 */
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Camera, ChevronDown, ChevronUp, Download, Plus, RotateCcw, Square, Undo2, X } from 'lucide-react';
import type { Design } from '@/contracts';
import { reduceOffset } from '@/domain/ar';
import { RENDER_MAX_SIDE, RENDER_QUALITY, photoDesignInput } from '@/domain/designs';
import { surfaceQuantities, type RoomDesign, type SurfaceDesign } from '@/domain/room';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { canvasToBlob, captionedCanvas } from '@/lib/canvas-image';
import type { ArFeatures } from '@/lib/live-ar';
import { designService, uploadDesignImage } from '@/services/designs';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { SavePanel } from '../designs/design-actions';
import { Quantities, SurfaceEditor, useRoomName } from '../room/room-panel';
import { lookFor, quantityProduct, type VizProduct } from '../room/viz-products';
import type { VizProducts } from '../room/use-viz-products';
import type { ArSnapshot, ArStatus, LiveArEngine } from './ar-engine';
import { useTryEvents } from '../use-try-events';

const chip = 'rounded-pill bg-black/65 px-3 py-1.5 text-sm text-white shadow-sm backdrop-blur-sm';

export function LiveArOverlay({
  engine,
  status,
  features,
  products,
  design,
  onDesign,
  autoProductIds = [],
}: {
  engine: LiveArEngine;
  status: ArStatus | null;
  features: ArFeatures;
  products: VizProducts;
  design: RoomDesign;
  onDesign: (d: RoomDesign) => void;
  /** The tile the page started with by itself, left out of the "tried" count. */
  autoProductIds?: string[];
}) {
  const t = useTranslations();
  const f = useFormat();
  const roomName = useRoomName();
  const [panel, setPanel] = React.useState(false);
  const [snap, setSnap] = React.useState<ArSnapshot | null>(null);
  const [snapError, setSnapError] = React.useState(false);
  const [taking, setTaking] = React.useState(false);
  const [saved, setSaved] = React.useState<Design | null>(null);

  const floor = design.surfaces.floor;
  const product = floor.productId ? products.productOf(floor.productId) : undefined;
  const look = React.useMemo(() => lookFor(design, 'floor', product), [design, product]);
  React.useEffect(() => engine.setLook(look), [engine, look]);

  const areaM2 = status?.areaM2 ?? 0;
  const rows = React.useMemo(
    () =>
      surfaceQuantities(
        design,
        (id) => {
          const p = products.productOf(id);
          return p ? quantityProduct(p) : undefined;
        },
        (id) => (id === 'floor' ? areaM2 : 0),
      ),
    [design, products, areaM2],
  );

  const phase = status?.phase ?? 'scanning';
  const tiled = phase === 'tiled';
  const [autoIds] = React.useState<ReadonlySet<string>>(() => new Set(autoProductIds));
  useTryEvents([floor.productId], tiled, autoIds);
  const setFloor = (s: SurfaceDesign) => onDesign({ ...design, surfaces: { ...design.surfaces, floor: s } });

  const takePicture = async () => {
    setTaking(true);
    setSnapError(false);
    try {
      setSnap(await engine.snapshot());
      setSaved(null);
    } catch {
      setSnapError(true);
    } finally {
      setTaking(false);
    }
  };

  const captionLines = (p: VizProduct | undefined) => [
    `DigiTiles · ${!p || p.photo ? t('vizPhoto.captionActual') : t('vizPhoto.captionMixed')}`,
    ...(p
      ? [
          `${t('viz3d.surfaces.floor')}: ${f.tx(p.card.name)} (${f.digits(`${p.widthMm}×${p.lengthMm}`)} ${t('vizPhoto.mm')})${
            p.photo ? '' : ` · ${t('viz3d.illustrationBadge')}`
          }`,
        ]
      : []),
  ];
  const picture = (s: ArSnapshot, maxSide: number) => {
    const k = Math.min(1, maxSide / Math.max(s.picture.width, s.picture.height));
    return captionedCanvas(
      [s.picture],
      Math.round(s.picture.width * k),
      Math.round(s.picture.height * k),
      captionLines(product),
    );
  };

  const download = async (s: ArSnapshot) => {
    const blob = await canvasToBlob(picture(s, Infinity), 0.92);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'digitiles-ar.jpg';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  const save = async (title: string): Promise<Design> => {
    const s = snap;
    if (!s?.marks || !look) throw new Error('snapshot');
    // The photo design's floor origin is elsewhere: move the pattern offset so the tiles stay where they were.
    const [offsetU, offsetV] = reduceOffset(look.layout, [
      floor.offsetU - s.marks.shift[0],
      floor.offsetV - s.marks.shift[1],
    ]);
    const forPhoto: RoomDesign = {
      ...design,
      surfaces: { ...design.surfaces, floor: { ...floor, offsetU, offsetV } },
    };
    const thumbKey = await uploadDesignImage(
      'thumb',
      await canvasToBlob(picture(s, RENDER_MAX_SIDE), RENDER_QUALITY),
    );
    const photoKey = await uploadDesignImage('room', await canvasToBlob(s.photo, 0.9));
    const body = photoDesignInput(title, forPhoto, rows, s.marks.setup, photoKey, thumbKey, 'ar');
    if (!body) throw new Error('marks');
    return designService.create(body);
  };

  const hint = !status
    ? t('ar.starting')
    : phase === 'scanning'
      ? status.onFloor
        ? t('ar.live.markHint')
        : t('ar.live.scanning')
      : phase === 'marking'
        ? status.onFloor
          ? t('ar.live.markHint')
          : t('ar.live.pointAtFloor')
        : null;

  return (
    <div
      className="flex h-full flex-col justify-between p-3 text-text"
      data-testid="ar-overlay"
      data-phase={phase}
    >
      <div className="flex items-start justify-between gap-2" data-ar-ui>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => void engine.end()}
          className="shadow-sm"
          data-testid="ar-exit"
        >
          <X />
          {t('ar.live.exit')}
        </Button>
        <div className="flex flex-col items-end gap-1 text-right" aria-live="polite">
          {hint && <p className={chip}>{hint}</p>}
          {status && status.marks > 0 && !tiled && (
            <p className={chip}>{t('ar.live.marks', { count: status.marks, n: f.num(status.marks) })}</p>
          )}
          {tiled && (
            <p className={chip} data-testid="ar-area">
              {t('ar.live.area', { m2: f.num(areaM2) })}
            </p>
          )}
          {status?.refused && <p className={chip}>{t(`ar.live.refused.${status.refused}`)}</p>}
          {status?.loading && <p className={chip}>{t('ar.live.loadingTiles')}</p>}
          {tiled && !features.depth && <p className={`${chip} max-w-[16rem]`}>{t('ar.live.noOcclusion')}</p>}
        </div>
      </div>

      {phase === 'no-floor' && (
        <div className="mx-auto w-full max-w-md" data-ar-ui>
          <Alert tone="warning" title={t('ar.live.noFloor.title')}>
            <p>{t('ar.live.noFloor.body')}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => engine.rescan()}>
                {t('ar.live.noFloor.retry')}
              </Button>
              <Button size="sm" asChild>
                <Link href="/visualizer?mode=photo">{t('ar.toPhoto')}</Link>
              </Button>
            </div>
          </Alert>
        </div>
      )}

      <div className="mx-auto w-full max-w-md space-y-2" data-ar-ui>
        {snap ? (
          <div
            className="max-h-[70vh] space-y-3 overflow-y-auto rounded-card bg-surface p-4 shadow-lg"
            data-testid="ar-picture"
          >
            <h2 className="font-semibold">{t('ar.live.pictureTitle')}</h2>
            <PicturePreview canvas={snap.picture} alt={t('ar.live.pictureAlt')} />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => void download(snap)}>
                <Download />
                {t('ar.live.download')}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSnap(null)}>
                {t('ar.live.back')}
              </Button>
            </div>
            {snap.marks ? (
              <>
                <SavePanel
                  saved={null}
                  defaultTitle={t('ar.live.defaultTitle', { room: roomName(design.room.type) })}
                  ready
                  onSave={({ title }) => save(title)}
                  onSaved={setSaved}
                />
                <p className="text-xs text-text-muted">{t('ar.live.privacy')}</p>
              </>
            ) : (
              <p className="text-sm text-text-muted">{t('ar.live.noMarks')}</p>
            )}
            {saved && (
              <Alert tone="success">
                {t('ar.live.savedHint')}{' '}
                <Link
                  href={`/visualizer?design=${encodeURIComponent(saved.id)}`}
                  className="font-semibold underline"
                >
                  {t('ar.live.savedOpen')}
                </Link>
              </Alert>
            )}
          </div>
        ) : (
          <>
            {tiled && panel && (
              <div className="max-h-[48vh] space-y-4 overflow-y-auto rounded-card bg-surface p-4 shadow-lg">
                <SurfaceEditor
                  id="floor"
                  design={design}
                  unit="m"
                  floorProducts={products.floorList}
                  wallProducts={products.wallList}
                  productOf={products.productOf}
                  onChange={setFloor}
                  onAllWalls={() => undefined}
                />
                <Quantities rows={rows} productOf={products.productOf} />
              </div>
            )}
            {snapError && <p className={chip}>{t('ar.live.snapshotFailed')}</p>}
            {tiled && !features.cameraAccess && (
              <p className={`${chip} block`}>{t('ar.live.noCameraAccess')}</p>
            )}
            <div className="flex flex-wrap justify-center gap-2">
              {!tiled && (
                <>
                  <Button
                    size="sm"
                    onClick={() => engine.mark()}
                    disabled={!status?.onFloor}
                    data-testid="ar-add"
                  >
                    <Plus />
                    {t('ar.live.addPoint')}
                  </Button>
                  {(status?.marks ?? 0) >= 3 && (
                    <Button size="sm" onClick={() => engine.finish()} data-testid="ar-done">
                      {t('ar.live.done')}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => engine.patch()}
                    disabled={!status?.onFloor && !status?.marks}
                    data-testid="ar-patch"
                  >
                    <Square />
                    {t('ar.live.patch')}
                  </Button>
                </>
              )}
              {(status?.marks ?? 0) > 0 && (
                <Button size="sm" variant="secondary" onClick={() => engine.undo()}>
                  <Undo2 />
                  {t('ar.live.undo')}
                </Button>
              )}
              {tiled && (
                <>
                  <Button size="sm" variant="secondary" onClick={() => engine.clear()}>
                    <RotateCcw />
                    {t('ar.live.clear')}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setPanel((p) => !p)}
                    aria-expanded={panel}
                    data-testid="ar-tiles"
                  >
                    {panel ? <ChevronDown /> : <ChevronUp />}
                    {panel ? t('ar.live.hideTiles') : t('ar.live.showTiles')}
                  </Button>
                  {features.cameraAccess && (
                    <Button
                      size="sm"
                      onClick={() => void takePicture()}
                      disabled={taking}
                      data-testid="ar-snapshot"
                    >
                      <Camera />
                      {t('ar.live.snapshot')}
                    </Button>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function PicturePreview({ canvas, alt }: { canvas: HTMLCanvasElement; alt: string }) {
  const [url, setUrl] = React.useState<string | null>(null);
  React.useEffect(() => {
    let live = true;
    let made: string | null = null;
    canvas.toBlob(
      (b) => {
        if (!live || !b) return;
        made = URL.createObjectURL(b);
        setUrl(made);
      },
      'image/jpeg',
      0.85,
    );
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [canvas]);
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- a local picture (blob URL), never uploaded here
    <img src={url} alt={alt} className="w-full rounded-ctl" />
  ) : (
    <div className="aspect-[4/3] w-full animate-pulse rounded-ctl bg-fill-subtle" aria-busy="true" />
  );
}
