'use client';
/**
 * Photo mode: tiles on the customer's own room photo. Four steps: choose a photo, mark a floor rectangle (the
 * camera is solved from it), enter one known length (the scale), then choose tiles per surface and adjust
 * outlines. The photo stays on the device unless the customer saves the design (then it is stored privately for them).
 */
import * as React from 'react';
import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { Camera, Download, ImagePlus, Minus, RotateCcw, Upload } from 'lucide-react';
import { useFormat } from '@/hooks/use-format';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/input';
import { Switch } from '@/components/ui/checkbox';
import { Alert, useToast } from '@/components/ui/feedback';
import { cn } from '@/lib/utils';
import type { Pt } from '@/domain/homography';
import { isConvexQuad } from '@/domain/homography';
import { isSimplePolygon } from '@/domain/polygon';
import { FLOOR_EDGES, FLOOR_FRAME, projectSurfaceSegment, type FloorEdge, type Pose } from '@/domain/pose';
import {
  DEFAULT_WALL_HEIGHT_MM,
  LENSES,
  PHOTO_SURFACES,
  autoFocal35,
  SCALE_LIMITS,
  kindOf,
  newSetup,
  outlineOf,
  quadEdges,
  sceneSurface,
  solveSetup,
  wallBase,
  type PhotoSetup,
  type PhotoSurfaceId,
  type SceneSurface,
} from '@/domain/photo-scene';
import {
  M2_TO_SQFT,
  SURFACE_IDS,
  defaultDesign,
  mmToUnit,
  surfaceQuantities,
  unitToMm,
  wallOf,
  type RoomDesign,
  type RoomType,
  type SurfaceDesign,
  type SurfaceId,
} from '@/domain/room';
import { PhotoInputError, meanShade, preparePhoto, type PreparedPhoto } from '@/lib/photo-input';
import { loadImage } from '@/lib/image-crop';
import { lookFor, quantityProduct, type VizProduct } from '../room/viz-products';
import type { Design } from '@/contracts';
import {
  RENDER_MAX_SIDE,
  RENDER_QUALITY,
  fromCamera,
  photoDesignInput,
  productTotals,
  toCamera,
  toDesignRoom,
  toDesignSurfaces,
  toRoomDesign,
} from '@/domain/designs';
import { canvasToBlob, whenReady, captionedCanvas } from '@/lib/canvas-image';
import { designService, uploadDesignImage } from '@/services/designs';
import { ConvertActions, SavePanel, ShareControls, type SaveRequest } from '../designs/design-actions';
import {
  Quantities,
  useRoomName,
  SourceBadge,
  SurfaceEditor,
  SurfacePicker,
  copyToAllWalls,
  type Unit,
} from '../room/room-panel';
import type { FacesState } from '../room/room-canvas';
import { PhotoOverlay } from './photo-overlay';
import { useTryEvents } from '../use-try-events';
import { RecommendPanel } from '../recommend/recommend-panel';
import { applyPicks, suggestedSurfaces } from '../recommend/apply';
import {
  AreaTools,
  DetectPanel,
  MaskPreview,
  TapLayer,
  useDetection,
  type AreaTool,
} from '../detect/detect-ui';
import type { PhotoCanvasHandle, PhotoLayer } from './photo-canvas';

const PhotoCanvas = dynamic(() => import('./photo-canvas'), { ssr: false });

const STEPS = ['photo', 'floor', 'scale', 'tiles'] as const;
type Step = (typeof STEPS)[number];

export interface PhotoModeProducts {
  floorList: VizProduct[];
  wallList: VizProduct[];
  productOf: (id: string) => VizProduct | undefined;
  /** Makes products loaded later (e.g. suggestions) known to productOf. */
  remember?: (ps: VizProduct[]) => void;
}

/** A light perspective grid of square cells on the floor, to check the corners and the lens. */
function floorGrid(pose: Pose): [Pt, Pt][] {
  const a = pose.a * 1000;
  const b = pose.b * 1000;
  const cell = a / 8;
  const out: [Pt, Pt][] = [];
  const u0 = -a;
  const u1 = 2 * a;
  const v0 = -2 * b;
  const v1 = b;
  for (let u = Math.ceil(u0 / cell) * cell; u <= u1; u += cell) {
    const s = projectSurfaceSegment(pose, FLOOR_FRAME, [u, v0], [u, v1]);
    if (s) out.push(s);
  }
  for (let v = Math.ceil(v0 / cell) * cell; v <= v1; v += cell) {
    const s = projectSurfaceSegment(pose, FLOOR_FRAME, [u0, v], [u1, v]);
    if (s) out.push(s);
  }
  return out;
}

function Stepper({ step, reached, onStep }: { step: Step; reached: number; onStep: (s: Step) => void }) {
  const t = useTranslations();
  const f = useFormat();
  return (
    <ol className="flex flex-wrap gap-2" aria-label={t('vizPhoto.stepsLabel')}>
      {STEPS.map((s, i) => (
        <li key={s}>
          <button
            type="button"
            disabled={i > reached}
            aria-current={s === step ? 'step' : undefined}
            onClick={() => onStep(s)}
            className={cn(
              'flex min-h-[36px] items-center gap-2 rounded-pill border px-3 text-sm disabled:opacity-50 max-md:min-h-[44px]',
              s === step ? 'border-primary bg-primary-tint font-semibold' : 'border-border',
            )}
          >
            <span aria-hidden className="grid size-5 place-items-center rounded-pill bg-card text-xs">
              {f.num(i + 1)}
            </span>
            {t(`vizPhoto.steps.${s}`)}
          </button>
        </li>
      ))}
    </ol>
  );
}

function PhotoPicker({ onPhoto }: { onPhoto: (p: PreparedPhoto) => void }) {
  const t = useTranslations();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const take = React.useRef<HTMLInputElement>(null);
  const choose = React.useRef<HTMLInputElement>(null);
  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      onPhoto(await preparePhoto(file));
    } catch (e) {
      setError(t(`vizPhoto.errors.${e instanceof PhotoInputError ? e.code : 'decode'}`));
    } finally {
      setBusy(false);
    }
  };
  const input = (ref: React.RefObject<HTMLInputElement | null>, capture: boolean, testId: string) => (
    <input
      ref={ref}
      type="file"
      accept="image/jpeg,image/png,image/webp"
      capture={capture ? 'environment' : undefined}
      className="sr-only"
      tabIndex={-1}
      aria-hidden
      data-testid={testId}
      onChange={(e) => {
        void onFile(e.target.files?.[0]);
        e.target.value = '';
      }}
    />
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => take.current?.click()} loading={busy}>
          <Camera />
          {t('vizPhoto.takePhoto')}
        </Button>
        <Button variant="secondary" onClick={() => choose.current?.click()} disabled={busy}>
          <Upload />
          {t('vizPhoto.choosePhoto')}
        </Button>
        {input(take, true, 'photo-take')}
        {input(choose, false, 'photo-file')}
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      <div className="text-sm">
        <p className="font-semibold">{t('vizPhoto.tipsTitle')}</p>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-text-muted">
          <li>{t('vizPhoto.tips.stand')}</li>
          <li>{t('vizPhoto.tips.corners')}</li>
          <li>{t('vizPhoto.tips.light')}</li>
        </ul>
      </div>
      <p className="text-sm text-text-muted">{t('vizPhoto.privacy')}</p>
    </div>
  );
}

/** Surface designs for photo mode: the floor tiled, walls as in the photo unless a wall tile was asked for. */
function nominalDesign(type: RoomType, floorId: string | null, wallId: string | null): RoomDesign {
  const d = defaultDesign(type, floorId, wallId);
  for (const id of SURFACE_IDS) {
    if (id === 'floor') continue;
    d.surfaces[id] = { ...d.surfaces[id], productId: id === 'wall-0' ? wallId : null, tiledHeightMm: null };
  }
  d.room = { ...d.room, heightMm: DEFAULT_WALL_HEIGHT_MM };
  return d;
}

/** Walls a suggested wall tile goes on in a photo: the walls already tiled, else the back wall. */
function photoWalls(design: RoomDesign): PhotoSurfaceId[] {
  const tiled = PHOTO_SURFACES.filter((id) => id !== 'floor' && design.surfaces[id].productId);
  return tiled.length ? tiled : ['wall-0'];
}

export function PhotoMode({
  products,
  roomType,
  initialFloorId,
  initialWallId = null,
  autoProductIds = [],
  knownLengthMm,
  saved: savedDesign = null,
  savedPhoto = null,
  onSavedChange,
}: {
  products: PhotoModeProducts;
  roomType: RoomType;
  initialFloorId: string | null;
  /** Products picked by the page to start with (not asked for), left out of the "tried" count. */
  autoProductIds?: string[];
  /** A wall tile asked for in the link: shown on the back wall. */
  initialWallId?: string | null;
  /** A known room length (from the link), offered as the far edge's length. */
  knownLengthMm: number | null;
  /** A saved photo design being reopened, with its photo prepared again. */
  saved?: Design | null;
  savedPhoto?: PreparedPhoto | null;
  onSavedChange?: (d: Design) => void;
}) {
  const t = useTranslations();
  const f = useFormat();
  const toast = useToast();
  const roomName = useRoomName();
  const reopened = savedDesign?.camera && savedPhoto ? { d: savedDesign, camera: savedDesign.camera } : null;
  const [photo, setPhoto] = React.useState<PreparedPhoto | null>(reopened ? savedPhoto : null);
  const [setup, setSetup] = React.useState<PhotoSetup | null>(() =>
    reopened && savedPhoto ? fromCamera(reopened.camera, savedPhoto.width, savedPhoto.height) : null,
  );
  const [step, setStep] = React.useState<Step>(reopened ? 'tiles' : 'photo');
  const [design, setDesign] = React.useState<RoomDesign>(() =>
    reopened
      ? toRoomDesign(reopened.d.room, reopened.d.surfaces)
      : nominalDesign(roomType, initialFloorId, initialWallId),
  );
  const [saved, setSaved] = React.useState<Design | null>(reopened ? savedDesign : null);
  const [selected, setSelected] = React.useState<PhotoSurfaceId>('floor');
  const [editOutline, setEditOutline] = React.useState(false);
  const [point, setPoint] = React.useState<number | null>(null);
  const [strength, setStrength] = React.useState(0.8);
  const [split, setSplit] = React.useState(0);
  const [unit, setUnit] = React.useState<Unit>('ft');
  const [scaleEdge, setScaleEdge] = React.useState<FloorEdge>(reopened?.camera.scale.edge ?? 'back');
  const [scaleText, setScaleText] = React.useState(() => {
    const mm = reopened?.camera.scale.mm ?? knownLengthMm;
    return mm ? String(Math.round(mmToUnit(mm, 'ft') * 100) / 100) : '';
  });
  const [faces, setFaces] = React.useState<Record<string, FacesState>>({});
  const [exporting, setExporting] = React.useState(false);
  const [exportError, setExportError] = React.useState(false);
  const canvasRef = React.useRef<PhotoCanvasHandle>(null);
  const [tool, setTool] = React.useState<AreaTool>(null);
  const [refineError, setRefineError] = React.useState(false);
  const detection = useDetection(
    photo?.url ?? null,
    setup?.width ?? 0,
    setup?.height ?? 0,
    setup?.focal35 ?? null,
    setSetup,
  );
  const { startPick } = detection;
  React.useEffect(() => {
    if (step !== 'floor') startPick(false);
  }, [step, startPick]);

  React.useEffect(() => () => void (photo && URL.revokeObjectURL(photo.url)), [photo]);

  const pose = React.useMemo(() => (setup ? solveSetup(setup) : null), [setup]);
  const quadValid = !!setup && isConvexQuad(setup.quad) && !!pose;
  const scaled = !!setup?.scale && !!pose;

  const surfaces = React.useMemo(() => {
    const out: Partial<Record<PhotoSurfaceId, SceneSurface | null>> = {};
    if (!setup || !pose || !setup.scale) return out;
    for (const id of PHOTO_SURFACES) {
      const s = design.surfaces[id];
      if (!s.productId) continue;
      out[id] = sceneSurface(setup, pose, id, wallOf(id) === null ? null : s.tiledHeightMm);
    }
    return out;
  }, [setup, pose, design]);

  const layers = React.useMemo(() => {
    if (!photo) return [];
    const out: PhotoLayer[] = [];
    for (const id of PHOTO_SURFACES) {
      const surface = surfaces[id];
      const pid = design.surfaces[id].productId;
      const look = surface && pid ? lookFor(design, id, products.productOf(pid)) : null;
      if (!surface || !look) continue;
      out.push({
        surface,
        look,
        shadeRef: meanShade(photo.shade, surface.outline, photo.width, photo.height, surface.mask),
      });
    }
    return out;
  }, [surfaces, design, products, photo]);

  const rows = React.useMemo(
    () =>
      surfaceQuantities(
        design,
        (id) => {
          const p = products.productOf(id);
          return p && quantityProduct(p);
        },
        (id: SurfaceId) => surfaces[id as PhotoSurfaceId]?.areaM2 ?? 0,
      ),
    [design, products, surfaces],
  );

  const [autoIds] = React.useState<ReadonlySet<string>>(() => new Set(autoProductIds));
  useTryEvents(
    layers.map((l) => design.surfaces[l.surface.id].productId),
    step === 'tiles',
    autoIds,
  );

  const grid = React.useMemo(() => (pose && step === 'floor' ? floorGrid(pose) : undefined), [pose, step]);
  const onFaces = React.useCallback(
    (key: string, state: FacesState) => setFaces((m) => (m[key] === state ? m : { ...m, [key]: state })),
    [],
  );

  const reached = !photo ? 0 : !quadValid ? 1 : !scaled ? 2 : 3;
  const surfaceName = (id: SurfaceId) => t(`viz3d.surfaces.${id}`);

  const usePhoto = (p: PreparedPhoto) => {
    // A new photo starts a new design.
    setSaved(null);
    setPhoto(p);
    setSetup(newSetup(p.width, p.height, p.focal35));
    setSplit(0);
    setEditOutline(false);
    setTool(null);
    setRefineError(false);
    setStep('floor');
  };

  if (!photo || !setup) {
    return (
      <div className="card max-w-2xl space-y-4 p-4">
        <Stepper step="photo" reached={0} onStep={() => undefined} />
        <h2 className="text-md font-semibold">{t('vizPhoto.photoTitle')}</h2>
        <PhotoPicker onPhoto={usePhoto} />
      </div>
    );
  }

  const sel = design.surfaces[selected];
  const selProduct = sel.productId ? products.productOf(sel.productId) : undefined;
  const selSurface = surfaces[selected] ?? null;
  const selOutline = pose && scaled ? outlineOf(setup, pose, selected) : null;
  const selBase = selected === 'floor' || !pose ? null : wallBase(setup, selected);
  const edges = quadEdges(setup.quad);
  const scaleMm = unitToMm(Number(scaleText), unit);
  const scaleOk =
    Number.isFinite(scaleMm) &&
    scaleMm >= SCALE_LIMITS.minMm &&
    scaleMm <= SCALE_LIMITS.maxMm &&
    scaleText !== '';
  const fitPoor = !!pose && pose.fitError > 0.015;
  const autoMm = step === 'floor' ? autoFocal35(setup) : null;
  const setSurface = (s: SurfaceDesign) =>
    setDesign({ ...design, surfaces: { ...design.surfaces, [selected]: s } });
  const updateSetup = (patch: Partial<PhotoSetup>) => setSetup({ ...setup, ...patch });
  const selFacesKey = layers.find((l) => l.surface.id === selected)?.look.source.key;

  /** The photo with the tiles and a caption naming each product, at most `maxSide` pixels on the long side. */
  const composite = async (maxSide: number): Promise<HTMLCanvasElement> => {
    const tiles = await whenReady(() => canvasRef.current?.renderFull());
    if (!tiles) throw new Error('render');
    const img = await loadImage(photo.url);
    const k = Math.min(1, maxSide / Math.max(photo.width, photo.height));
    const W = Math.round(photo.width * k);
    const H = Math.round(photo.height * k);
    const used = PHOTO_SURFACES.flatMap((id) => {
      const pid = surfaces[id] ? design.surfaces[id].productId : null;
      const p = pid ? products.productOf(pid) : undefined;
      return p ? [{ id, p }] : [];
    });
    const allPhoto = used.every((u) => u.p.photo);
    const lines = [
      `DigiTiles · ${allPhoto ? t('vizPhoto.captionActual') : t('vizPhoto.captionMixed')}`,
      ...used.map(
        ({ id, p }) =>
          `${surfaceName(id)}: ${f.tx(p.card.name)} (${f.digits(`${p.widthMm}×${p.lengthMm}`)} ${t('vizPhoto.mm')})${
            p.photo ? '' : ` · ${t('viz3d.illustrationBadge')}`
          }`,
      ),
    ];
    return captionedCanvas([img, tiles], W, H, lines);
  };

  const download = async () => {
    setExporting(true);
    setExportError(false);
    try {
      const blob = await canvasToBlob(await composite(Infinity), 0.92);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'digitiles-room.jpg';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      setExportError(true);
    } finally {
      setExporting(false);
    }
  };

  const canSave = step === 'tiles' && scaled && layers.length > 0;
  const onSave = async ({ title, asNew }: SaveRequest): Promise<Design> => {
    const thumb = await canvasToBlob(await composite(RENDER_MAX_SIDE), RENDER_QUALITY);
    const thumbKey = await uploadDesignImage('thumb', thumb);
    if (saved && !asNew)
      return designService.update(saved.id, {
        title,
        room: toDesignRoom(design),
        surfaces: toDesignSurfaces(design, rows, PHOTO_SURFACES),
        camera: toCamera(setup),
        thumbKey,
      });
    // Every saved design keeps its own copy of the photo: deleting one design never removes another's photo.
    const photoKey = await uploadDesignImage('room', photo.blob);
    const body = photoDesignInput(title, design, rows, setup, photoKey, thumbKey);
    if (!body) throw new Error('scale');
    return designService.create(body);
  };
  const onSaved = (d: Design) => {
    setSaved(d);
    onSavedChange?.(d);
  };

  const outlineValid = selOutline ? isSimplePolygon(selOutline) : true;
  const editing = step === 'tiles' && editOutline && !!selOutline;
  const selKind = kindOf(selected);
  const selMask = setup.masks[selKind];
  const tapping = step === 'tiles' && !!tool && !!selMask && !editing;
  // Picking the floor by a tap: the tap layer takes the photo, so the corner handles step aside meanwhile.
  const pickingFloor = step === 'floor' && detection.picking;
  const onTap = async (x: number, y: number) => {
    if (!tool || detection.busy) return;
    setRefineError(false);
    const ok = await detection.refine(selKind, setup.prompts[selKind], [x, y, tool === 'add' ? 1 : 0]);
    setRefineError(!ok);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="min-w-0 space-y-3">
        <Stepper step={step} reached={reached} onStep={setStep} />
        <div
          className="relative mx-auto w-full overflow-hidden rounded-card border border-border bg-navy"
          style={{
            aspectRatio: `${photo.width} / ${photo.height}`,
            maxWidth: `calc(70vh * ${photo.width / photo.height})`,
          }}
          data-testid="photo-stage"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- local blob: URL of the customer's photo */}
          <img
            src={photo.url}
            alt={t('vizPhoto.photoAlt')}
            className="absolute inset-0 size-full"
            draggable={false}
          />
          {step === 'tiles' && pose && scaled && (
            <div
              className="pointer-events-none absolute inset-0"
              style={split > 0 ? { clipPath: `inset(0 0 0 ${split}%)` } : undefined}
              data-testid="photo-tiles"
            >
              <PhotoCanvas
                pose={pose}
                layers={layers}
                shade={photo.shade}
                strength={strength}
                onFaces={onFaces}
                handle={canvasRef}
                fallback={
                  <div className="grid size-full place-items-center bg-card/80 p-6 text-center text-sm">
                    {t('vizPhoto.noWebgl')}
                  </div>
                }
              />
            </div>
          )}
          {step === 'tiles' && split > 0 && (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow"
              style={{ left: `${split}%` }}
            />
          )}
          {step === 'floor' && setup.masks.floor && <MaskPreview mask={setup.masks.floor} />}
          {tapping && selMask && <MaskPreview mask={selMask} />}
          {tapping && <TapLayer label={t(`vizDetect.tapLabel.${tool}`)} onTap={(x, y) => void onTap(x, y)} />}
          {pickingFloor && (
            <TapLayer label={t('vizDetect.pickLabel')} onTap={(x, y) => void detection.pickFloor(x, y)} />
          )}
          {step === 'floor' && !pickingFloor && (
            <PhotoOverlay
              width={photo.width}
              height={photo.height}
              quad={setup.quad}
              quadValid={quadValid}
              onQuad={(quad) => updateSetup({ quad })}
              grid={grid}
              gridMask={setup.masks.floor}
            />
          )}
          {step === 'scale' && (
            <PhotoOverlay
              width={photo.width}
              height={photo.height}
              quad={setup.quad}
              edge={edges[scaleEdge]}
            />
          )}
          {editing && (
            <PhotoOverlay
              width={photo.width}
              height={photo.height}
              outline={selOutline}
              outlineValid={outlineValid}
              onOutline={(o) => updateSetup({ outlines: { ...setup.outlines, [selected]: o } })}
              selectedPoint={point}
              onSelectPoint={setPoint}
              base={selBase}
              onBase={
                selected === 'floor'
                  ? undefined
                  : (b) => updateSetup({ bases: { ...setup.bases, [selected]: b } })
              }
            />
          )}
          {step === 'tiles' && selProduct && !editing && (
            <div className="pointer-events-none absolute left-2 top-2">
              <SourceBadge product={selProduct} />
            </div>
          )}
        </div>

        {step === 'tiles' && (
          <div>
            <Label htmlFor="p-split">{t('vizPhoto.compare')}</Label>
            <input
              id="p-split"
              type="range"
              min={0}
              max={100}
              step={1}
              value={split}
              aria-valuetext={t('vizPhoto.compareValue', { pct: f.num(split) })}
              onChange={(e) => setSplit(Number(e.target.value))}
              className="w-full accent-[rgb(var(--primary))]"
            />
          </div>
        )}
        {selFacesKey && faces[selFacesKey] === 'error' && <Alert tone="error">{t('viz3d.facesError')}</Alert>}
        <p className="text-sm text-text-muted">
          {t('vizPhoto.disclaimer')} {t('viz.disclaimer')}
        </p>
      </div>

      <div className="space-y-4">
        {step === 'photo' && (
          <div className="card space-y-4 p-4">
            <h2 className="text-md font-semibold">{t('vizPhoto.photoTitle')}</h2>
            <PhotoPicker onPhoto={usePhoto} />
          </div>
        )}

        {step === 'floor' && (
          <div className="card space-y-4 p-4">
            <h2 className="text-md font-semibold">{t('vizPhoto.floorTitle')}</h2>
            <p className="text-sm text-text-muted">{t('vizPhoto.floorHint')}</p>
            <DetectPanel detection={detection} />
            {photo.warnings.map((w) => (
              <Alert key={w} tone="warning">
                {t(`vizPhoto.warnings.${w}`)}
              </Alert>
            ))}
            <div>
              <Label htmlFor="p-lens">{t('vizPhoto.lens')}</Label>
              <Select
                id="p-lens"
                value={setup.lens}
                onChange={(e) => updateSetup({ lens: e.target.value as PhotoSetup['lens'] })}
              >
                {LENSES.filter((l) => l !== 'exif' || setup.focal35).map((l) => (
                  <option key={l} value={l}>
                    {l === 'exif'
                      ? t('vizPhoto.lenses.exif', { mm: f.num(setup.focal35 ?? 0) })
                      : l === 'auto'
                        ? autoMm
                          ? t('vizPhoto.lenses.auto', { mm: f.num(Math.round(autoMm)) })
                          : t('vizPhoto.lenses.autoNone')
                        : t(`vizPhoto.lenses.${l}`)}
                  </option>
                ))}
              </Select>
              {!setup.focal35 && <p className="mt-1 text-sm text-text-muted">{t('vizPhoto.lensUnknown')}</p>}
            </div>
            {!quadValid && <Alert tone="warning">{t('vizPhoto.quadInvalid')}</Alert>}
            {quadValid && fitPoor && <Alert tone="warning">{t('vizPhoto.fitPoor')}</Alert>}
            <p className="text-sm text-text-muted">{t('vizPhoto.gridHint')}</p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setStep('scale')} disabled={!quadValid}>
                {t('vizPhoto.next')}
              </Button>
              <Button variant="secondary" onClick={() => setStep('photo')}>
                <ImagePlus />
                {t('vizPhoto.otherPhoto')}
              </Button>
            </div>
          </div>
        )}

        {step === 'scale' && (
          <div className="card space-y-4 p-4">
            <h2 className="text-md font-semibold">{t('vizPhoto.scaleTitle')}</h2>
            <p className="text-sm text-text-muted">{t('vizPhoto.scaleHint')}</p>
            <div>
              <Label htmlFor="p-edge">{t('vizPhoto.edge')}</Label>
              <Select
                id="p-edge"
                value={scaleEdge}
                onChange={(e) => setScaleEdge(e.target.value as FloorEdge)}
              >
                {FLOOR_EDGES.map((e) => (
                  <option key={e} value={e}>
                    {t(`vizPhoto.edges.${e}`)}
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid grid-cols-[1fr_auto] items-end gap-2">
              <div>
                <Label htmlFor="p-length">
                  {t('vizPhoto.edgeLength', { unit: t(`viz3d.unitShort.${unit}`) })}
                </Label>
                <Input
                  id="p-length"
                  type="number"
                  inputMode="decimal"
                  min={Math.round(mmToUnit(SCALE_LIMITS.minMm, unit) * 100) / 100}
                  max={Math.round(mmToUnit(SCALE_LIMITS.maxMm, unit) * 100) / 100}
                  step={unit === 'ft' ? 0.1 : 0.01}
                  value={scaleText}
                  aria-invalid={(scaleText !== '' && !scaleOk) || undefined}
                  onChange={(e) => setScaleText(e.target.value)}
                />
              </div>
              <Select
                aria-label={t('viz3d.unit')}
                className="w-auto"
                value={unit}
                onChange={(e) => {
                  const next = e.target.value as Unit;
                  if (scaleOk) setScaleText(String(Math.round(mmToUnit(scaleMm, next) * 100) / 100));
                  setUnit(next);
                }}
              >
                <option value="ft">{t('viz3d.ft')}</option>
                <option value="m">{t('viz3d.m')}</option>
              </Select>
            </div>
            {scaleText !== '' && !scaleOk && (
              <p className="text-sm text-danger" role="alert">
                {t('vizPhoto.lengthRange', {
                  min: f.num(Math.round(mmToUnit(SCALE_LIMITS.minMm, unit) * 10) / 10),
                  max: f.num(Math.round(mmToUnit(SCALE_LIMITS.maxMm, unit) * 10) / 10),
                  unit: t(`viz3d.unitShort.${unit}`),
                })}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={!scaleOk || !quadValid}
                onClick={() => {
                  updateSetup({ scale: { edge: scaleEdge, mm: scaleMm } });
                  setStep('tiles');
                }}
              >
                {t('vizPhoto.useLength')}
              </Button>
              <Button variant="secondary" onClick={() => setStep('floor')}>
                {t('vizPhoto.back')}
              </Button>
            </div>
          </div>
        )}

        {step === 'tiles' && (
          <>
            <div className="card space-y-4 p-4">
              <SurfacePicker
                ids={PHOTO_SURFACES}
                value={selected}
                onChange={(id) => {
                  setSelected(id);
                  setPoint(null);
                  if (kindOf(id) !== selKind) setTool(null);
                  setRefineError(false);
                }}
              />
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="p-outline" className="mb-0">
                  {t('vizPhoto.editOutline')}
                </Label>
                <Switch
                  id="p-outline"
                  checked={editOutline}
                  onCheckedChange={(on) => {
                    setEditOutline(on);
                    if (on) setTool(null);
                  }}
                />
              </div>
              {editOutline && (
                <div className="space-y-2 text-sm">
                  <p className="text-text-muted">
                    {selected === 'floor' ? t('vizPhoto.outlineHintFloor') : t('vizPhoto.outlineHintWall')}
                  </p>
                  {!outlineValid && <Alert tone="warning">{t('vizPhoto.outlineInvalid')}</Alert>}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={point === null || !selOutline || selOutline.length <= 3}
                      onClick={() => {
                        if (point === null || !selOutline) return;
                        updateSetup({
                          outlines: {
                            ...setup.outlines,
                            [selected]: selOutline.filter((_, j) => j !== point),
                          },
                        });
                        setPoint(null);
                      }}
                    >
                      <Minus />
                      {t('vizPhoto.removePoint')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        const outlines = { ...setup.outlines };
                        const bases = { ...setup.bases };
                        delete outlines[selected];
                        if (selected !== 'floor') delete bases[selected];
                        updateSetup({ outlines, bases });
                        setPoint(null);
                      }}
                    >
                      <RotateCcw />
                      {t('vizPhoto.resetOutline')}
                    </Button>
                  </div>
                </div>
              )}
              <AreaTools
                kind={selKind}
                hasMask={!!selMask}
                canRefine={detection.canRefine()}
                tool={tool}
                onTool={(next) => {
                  setTool(next);
                  setRefineError(false);
                  if (next) setEditOutline(false);
                }}
                onClear={() => {
                  detection.clear(selKind);
                  setTool(null);
                  setRefineError(false);
                }}
                busy={detection.busy}
                error={refineError}
              />
              {sel.productId && !selSurface && <Alert tone="warning">{t('vizPhoto.surfaceUnusable')}</Alert>}
              <SurfaceEditor
                key={selected}
                id={selected}
                design={design}
                unit={unit}
                floorProducts={products.floorList}
                wallProducts={products.wallList}
                productOf={products.productOf}
                onChange={setSurface}
                onAllWalls={() => setDesign(copyToAllWalls(design, selected))}
                photo
              />
            </div>

            <div className="card space-y-3 p-4">
              <h2 className="font-semibold">{t('vizSuggest.title')}</h2>
              <RecommendPanel
                roomType={design.room.type}
                defaultSurfaces={suggestedSurfaces(design.room.type)}
                areas={() => {
                  const area = (id: PhotoSurfaceId) =>
                    (pose
                      ? (sceneSurface(
                          setup,
                          pose,
                          id,
                          wallOf(id) === null ? null : design.surfaces[id].tiledHeightMm,
                        )?.areaM2 ?? 0)
                      : 0) * M2_TO_SQFT;
                  return {
                    floor: area('floor'),
                    wall: photoWalls(design).reduce((sum, id) => sum + area(id), 0),
                  };
                }}
                productOf={products.productOf}
                remember={products.remember}
                onApply={(picks) => {
                  setDesign(applyPicks(design, picks, photoWalls(design)));
                  toast({ tone: 'success', title: t('vizSuggest.applied') });
                }}
              />
            </div>

            <div className="card space-y-3 p-4">
              <div>
                <Label htmlFor="p-light">
                  {t('vizPhoto.matchLight', { pct: f.num(Math.round(strength * 100)) })}
                </Label>
                <input
                  id="p-light"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(strength * 100)}
                  onChange={(e) => setStrength(Number(e.target.value) / 100)}
                  className="w-full accent-[rgb(var(--primary))]"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  onClick={download}
                  loading={exporting}
                  disabled={layers.length === 0}
                >
                  <Download />
                  {t('vizPhoto.download')}
                </Button>
                <Button variant="ghost" onClick={() => setStep('floor')}>
                  {t('vizPhoto.adjustFloor')}
                </Button>
              </div>
              {exportError && <Alert tone="error">{t('vizPhoto.downloadFailed')}</Alert>}
            </div>

            <div className="card space-y-3 p-4">
              <h2 className="font-semibold">{t('viz3d.estimateTitle')}</h2>
              <Quantities rows={rows} productOf={products.productOf} />
              <p className="text-xs text-text-muted">{t('vizPhoto.estimateNote')}</p>
              <ConvertActions
                totals={productTotals(toDesignSurfaces(design, rows, PHOTO_SURFACES))}
                title={saved?.title}
              />
            </div>

            <div className="card space-y-3 p-4">
              <h2 className="font-semibold">{t('vizDesigns.saveTitle')}</h2>
              <SavePanel
                saved={saved}
                defaultTitle={t('vizDesigns.defaultTitle', { room: roomName(design.room.type) })}
                ready={canSave}
                notReadyHint={t('vizDesigns.photoNotReady')}
                onSave={onSave}
                onSaved={onSaved}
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
          </>
        )}
      </div>
    </div>
  );
}
