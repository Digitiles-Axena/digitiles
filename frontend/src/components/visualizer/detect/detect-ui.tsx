'use client';
/**
 * Surface detection in photo mode: the detection state (useDetection), the floor-step panel (with "tap the floor"
 * when the floor found looks wrong), the tap-to-add or -remove tools for the tiles step, and a tinted preview of a
 * detected area.
 *
 * After the floor and walls are found, the room is measured with a depth model (domain/room-layout.ts): the lines
 * where the walls meet the floor (also behind furniture), the room's corners and the wall tops then place the floor
 * rectangle and the walls. When that finds nothing usable, the floor corners from the floor's outline are kept.
 */
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Eraser, MousePointerClick, Plus, ScanSearch, Server, Sparkles, Trash2 } from 'lucide-react';
import { useFormat } from '@/hooks/use-format';
import { useSession } from '@/hooks/use-session';
import { Link, usePathname } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { ApiError } from '@/services/http';
import { quadFromLines } from '@/domain/auto-corners';
import { addPoint, detectSurfaces, floorAt, refineSurface, type Segmenter } from '@/domain/detect';
import { SEED_POINTS, type BinaryMask, type PromptPoint, type SurfaceKind } from '@/domain/masks';
import { DEFAULT_FOCAL35, focalPx } from '@/domain/pose';
import { applyRoomLayout, type PhotoSetup } from '@/domain/photo-scene';
import { fitRoomLayout, type DepthMap } from '@/domain/room-layout';
import { DEPTH_DOWNLOAD_MB, browserDepth, serverDepth } from './depth';
import {
  BrowserSegmenter,
  FIRST_DOWNLOAD_MB,
  SegError,
  ServerSegmenter,
  detectionImage,
  type DetectImage,
} from './segmenters';

export type DetectStatus =
  | { kind: 'idle' }
  | { kind: 'loading'; pct: number | null }
  | { kind: 'reading' }
  | { kind: 'measuring'; pct: number | null }
  | {
      kind: 'done';
      /** How the corners were placed, or null when they were not. */
      corners: 'walls' | 'area' | null;
      floor: boolean;
      walls: boolean;
      /** The floor found may include furniture (see `Detection.mixed`); no corners were placed. */
      mixed: boolean;
      /**
       * The room layout from depth: walls placed for all walls it found ('full', two or more; 'partial', one), none
       * found ('none'), the depth step did not run ('failed'), or it was not tried (no clear floor).
       */
      layout: 'full' | 'partial' | 'none' | 'failed' | null;
      where: 'device' | 'server';
    }
  | { kind: 'failed'; where: 'device' | 'server'; reason: string };

type SetSetup = React.Dispatch<React.SetStateAction<PhotoSetup | null>>;

type LayoutStatus = Extract<DetectStatus, { kind: 'done' }>['layout'];

/** The room layout for a floor mask, with the floor rectangle on its wall lines when they give one. */
function fitLayout(
  depth: DepthMap,
  floor: BinaryMask,
  walls: BinaryMask | undefined,
  width: number,
  height: number,
  f: number,
) {
  const layout = fitRoomLayout(depth, floor, walls, width, height);
  if (!layout) return null;
  // The wall lines lie on the floor's plane even where furniture hides them, so no floor-mask check is needed.
  const quad = quadFromLines(layout.footLines, width, height, f, () => true)?.quad ?? null;
  return { layout, quad };
}

const layoutStatus = (fitted: ReturnType<typeof fitLayout>): LayoutStatus =>
  !fitted ? 'none' : fitted.layout.walls.length >= 2 ? 'full' : 'partial';

/** Detection for one photo. Results go straight into the photo setup (corners, masks, prompts). */
export function useDetection(
  photoUrl: string | null,
  width: number,
  height: number,
  focal35: number | null,
  setSetup: SetSetup,
) {
  const [status, setStatus] = React.useState<DetectStatus>({ kind: 'idle' });
  const [busy, setBusy] = React.useState(false);
  /** Waiting for a tap on the floor (the next tap on the photo picks the floor). */
  const [picking, setPicking] = React.useState(false);
  const [pickFailed, setPickFailed] = React.useState(false);
  const browser = React.useRef<BrowserSegmenter | null>(null);
  const active = React.useRef<Segmenter | null>(null);
  const image = React.useRef<DetectImage | null>(null);
  /** The room's depth and the walls mask for this photo, so a picked floor can be laid out again. */
  const room = React.useRef<{ depth: DepthMap; walls: BinaryMask | undefined } | null>(null);
  /** Where detection last ran, its walls mask, and whether the room was measured (or tried) for this photo. */
  const ran = React.useRef<{
    where: 'device' | 'server';
    walls: BinaryMask | undefined;
    measured: boolean;
  } | null>(null);
  const current = React.useRef(photoUrl);

  React.useEffect(() => {
    current.current = photoUrl;
    setStatus({ kind: 'idle' });
    setPicking(false);
    setPickFailed(false);
    active.current = null;
    image.current = null;
    room.current = null;
    ran.current = null;
  }, [photoUrl]);
  const focal = () => focalPx(width, height, focal35 ?? DEFAULT_FOCAL35);

  /** The room's depth from the model, in the browser or on the server. */
  const measure = (where: 'device' | 'server', img: DetectImage, onPct?: (pct: number | null) => void) =>
    where === 'device'
      ? browserDepth(img, (loaded, total) =>
          onPct?.(total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : null),
        )
      : serverDepth(img);
  React.useEffect(() => () => browser.current?.dispose(), []);

  const run = async (where: 'device' | 'server') => {
    if (!photoUrl) return;
    const url = photoUrl;
    const stale = () => current.current !== url;
    setBusy(true);
    try {
      image.current ??= await detectionImage(photoUrl);
      let seg: Segmenter;
      if (where === 'device') {
        browser.current ??= new BrowserSegmenter();
        setStatus({ kind: 'loading', pct: null });
        await browser.current.prepare(image.current, (loaded, total) =>
          setStatus({
            kind: 'loading',
            pct: total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : null,
          }),
        );
        seg = browser.current;
      } else {
        seg = new ServerSegmenter(image.current);
      }
      setStatus({ kind: 'reading' });
      setPicking(false);
      setPickFailed(false);
      const det = await detectSurfaces(seg, width, height, focal());
      // Encoding the photo took most of the memory; give it back now (taps restore the kept embedding).
      if (seg === browser.current) browser.current.release();
      if (stale()) return;
      active.current = seg;
      room.current = null;
      ran.current = { where, walls: det.masks.walls, measured: false };
      // Measure the room when the floor found is clear (a floor mixed with furniture gives no reliable plane).
      let layout: LayoutStatus = null;
      let fitted: ReturnType<typeof fitLayout> = null;
      const floor = det.masks.floor;
      if (floor && !det.mixed) {
        setStatus({ kind: 'measuring', pct: null });
        ran.current.measured = true;
        try {
          const depth = await measure(where, image.current, (pct) => {
            if (!stale()) setStatus({ kind: 'measuring', pct });
          });
          room.current = { depth, walls: det.masks.walls };
          fitted = fitLayout(depth, floor, det.masks.walls, width, height, focal());
          layout = layoutStatus(fitted);
        } catch {
          layout = 'failed';
        }
        if (stale()) return;
      }
      setSetup((s) => {
        if (!s) return s;
        const outlines = { ...s.outlines };
        delete outlines.floor;
        const next: PhotoSetup = {
          ...s,
          masks: det.masks,
          prompts: det.prompts,
          quad: det.corners?.quad ?? s.quad,
          outlines,
        };
        return fitted ? applyRoomLayout(next, fitted.layout, fitted.quad).setup : next;
      });
      setStatus({
        kind: 'done',
        corners: fitted?.quad ? 'walls' : (det.corners?.basis ?? null),
        floor: !!det.masks.floor,
        walls: !!det.masks.walls,
        mixed: det.mixed,
        layout,
        where,
      });
    } catch (e) {
      if (stale()) return;
      const reason =
        e instanceof SegError
          ? e.reason
          : e instanceof ApiError
            ? e.code === 'UNAUTHENTICATED' || e.code === 'SESSION_EXPIRED'
              ? 'signin'
              : e.code === 'RATE_LIMITED'
                ? 'rate'
                : 'unavailable'
            : 'failed';
      setStatus({ kind: 'failed', where, reason });
    } finally {
      setBusy(false);
    }
  };

  /** Adds (label 1) or removes (label 0) the area at a tapped point; false when the model found nothing. */
  const refine = async (kind: SurfaceKind, prompts: PromptPoint[] | undefined, p: PromptPoint) => {
    const seg = active.current;
    if (!seg) return false;
    const url = current.current;
    setBusy(true);
    try {
      const seeds = SEED_POINTS[kind];
      const before = prompts ?? seeds;
      // Seeds stay first; some may have been overruled by earlier taps.
      const keep = before.filter((q) =>
        seeds.some((s) => s[0] === q[0] && s[1] === q[1] && s[2] === q[2]),
      ).length;
      const points = addPoint(before, p, keep);
      const mask = await refineSurface(seg, kind, points);
      if (current.current !== url) return true;
      if (!mask) return false;
      setSetup(
        (s) => s && { ...s, masks: { ...s.masks, [kind]: mask }, prompts: { ...s.prompts, [kind]: points } },
      );
      return true;
    } catch {
      return false;
    } finally {
      setBusy(false);
    }
  };

  /** Picks the floor from a tap (photo fractions), replacing the floor found and its corners. */
  const pickFloor = async (x: number, y: number) => {
    const seg = active.current;
    if (!seg || busy) return;
    const url = current.current;
    setBusy(true);
    setPickFailed(false);
    try {
      const pick = await floorAt(seg, [x, y], width, height, focal());
      if (current.current !== url) return;
      if (!pick) {
        setPickFailed(true);
        return;
      }
      // With the room measured already, the walls are laid out again on the picked floor (no model run needed);
      // when the first floor found was mixed with furniture, the room is measured now.
      let measuredNow = false;
      if (!room.current && ran.current && !ran.current.measured && image.current) {
        ran.current.measured = true;
        measuredNow = true;
        try {
          const depth = await measure(ran.current.where, image.current);
          if (current.current !== url) return;
          room.current = { depth, walls: ran.current.walls };
        } catch {
          // Keep the corners from the picked floor's outline.
        }
      }
      const kept = room.current;
      const fitted = kept ? fitLayout(kept.depth, pick.mask, kept.walls, width, height, focal()) : null;
      setSetup((s) => {
        if (!s) return s;
        const outlines = { ...s.outlines };
        delete outlines.floor;
        const next: PhotoSetup = {
          ...s,
          masks: { ...s.masks, floor: pick.mask },
          prompts: { ...s.prompts, floor: pick.prompts },
          quad: pick.corners?.quad ?? s.quad,
          outlines,
        };
        return fitted ? applyRoomLayout(next, fitted.layout, fitted.quad).setup : next;
      });
      setStatus((st) =>
        st.kind === 'done'
          ? {
              ...st,
              floor: true,
              mixed: false,
              corners: fitted?.quad ? 'walls' : (pick.corners?.basis ?? null),
              layout: kept ? layoutStatus(fitted) : measuredNow ? 'failed' : st.layout,
            }
          : st,
      );
      setPicking(false);
    } catch {
      if (current.current === url) setPickFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const startPick = React.useCallback((on: boolean) => {
    setPicking(on);
    setPickFailed(false);
  }, []);

  const clear = (kind: SurfaceKind) =>
    setSetup((s) => {
      if (!s) return s;
      const masks = { ...s.masks };
      const prompts = { ...s.prompts };
      delete masks[kind];
      delete prompts[kind];
      return { ...s, masks, prompts };
    });

  return {
    status,
    busy,
    run,
    refine,
    clear,
    canRefine: () => !!active.current,
    picking,
    pickFailed,
    startPick,
    pickFloor,
  };
}

export type Detection = ReturnType<typeof useDetection>;

export function DetectPanel({ detection }: { detection: Detection }) {
  const t = useTranslations();
  const f = useFormat();
  const pathname = usePathname();
  const { signedIn } = useSession();
  const { status, busy, run, picking, pickFailed, startPick } = detection;
  const server = (
    <div className="space-y-2">
      <p className="text-sm text-text-muted">{t('vizDetect.serverNote')}</p>
      {signedIn ? (
        <Button variant="secondary" size="sm" onClick={() => run('server')} loading={busy}>
          <Server />
          {t('vizDetect.useServer')}
        </Button>
      ) : (
        <Button variant="secondary" size="sm" asChild>
          <Link href={`/login?next=${encodeURIComponent(`${pathname}?mode=photo`)}`}>
            {t('vizDetect.signInForServer')}
          </Link>
        </Button>
      )}
    </div>
  );
  return (
    <section className="space-y-3 rounded-ctl border border-border p-3" aria-labelledby="detect-title">
      <h3 id="detect-title" className="flex items-center gap-2 font-semibold">
        <Sparkles className="size-4" aria-hidden />
        {t('vizDetect.title')}
      </h3>
      {status.kind === 'idle' && (
        <>
          <p className="text-sm text-text-muted">
            {t('vizDetect.intro', { mb: f.num(FIRST_DOWNLOAD_MB + DEPTH_DOWNLOAD_MB) })}
          </p>
          <Button size="sm" onClick={() => run('device')} loading={busy}>
            <ScanSearch />
            {t('vizDetect.run')}
          </Button>
        </>
      )}
      {status.kind === 'loading' && (
        <div className="space-y-1" role="status">
          <p className="text-sm">
            {status.pct === null
              ? t('vizDetect.starting')
              : t('vizDetect.downloading', { pct: f.num(status.pct) })}
          </p>
          <div className="h-2 overflow-hidden rounded-pill bg-fill-subtle">
            <div className="h-full bg-primary transition-all" style={{ width: `${status.pct ?? 5}%` }} />
          </div>
        </div>
      )}
      {status.kind === 'reading' && (
        <p className="text-sm" role="status">
          {t('vizDetect.reading')}
        </p>
      )}
      {status.kind === 'measuring' && (
        <div className="space-y-1" role="status">
          <p className="text-sm">
            {status.pct === null
              ? t('vizDetect.measuring')
              : t('vizDetect.measuringDownload', { pct: f.num(status.pct) })}
          </p>
          {status.pct !== null && (
            <div className="h-2 overflow-hidden rounded-pill bg-fill-subtle">
              <div className="h-full bg-primary transition-all" style={{ width: `${status.pct}%` }} />
            </div>
          )}
        </div>
      )}
      {status.kind === 'done' && (
        <>
          <Alert tone={status.corners === 'walls' ? 'success' : 'warning'}>
            {status.mixed
              ? t('vizDetect.mixed')
              : status.corners === 'walls'
                ? t('vizDetect.found')
                : status.corners === 'area'
                  ? t('vizDetect.foundRough')
                  : status.floor
                    ? t('vizDetect.noCorners')
                    : t('vizDetect.noFloor')}
          </Alert>
          {status.layout && !status.mixed && (
            <p className="text-sm" data-testid="layout-result">
              {t(
                status.layout === 'full'
                  ? 'vizDetect.layoutFound'
                  : status.layout === 'partial'
                    ? 'vizDetect.layoutPartial'
                    : status.layout === 'none'
                      ? 'vizDetect.layoutNone'
                      : 'vizDetect.layoutFailed',
              )}
            </p>
          )}
          <p className="text-xs text-text-muted">
            {status.where === 'device' ? t('vizDetect.ranOnDevice') : t('vizDetect.ranOnServer')}
          </p>
          {status.layout === 'failed' && status.where === 'device' && server}
          {picking ? (
            <div className="space-y-2" data-testid="pick-floor">
              <p className="text-sm font-semibold" role="status">
                {busy ? t('vizDetect.pickLooking') : t('vizDetect.pickHint')}
              </p>
              {pickFailed && <Alert tone="warning">{t('vizDetect.pickFailed')}</Alert>}
              <Button variant="ghost" size="sm" onClick={() => startPick(false)} disabled={busy}>
                {t('actions.cancel')}
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {detection.canRefine() && (
                <Button
                  size="sm"
                  variant={status.mixed || !status.floor ? 'primary' : 'secondary'}
                  onClick={() => startPick(true)}
                  disabled={busy}
                >
                  <MousePointerClick />
                  {status.mixed || !status.floor ? t('vizDetect.pickFloor') : t('vizDetect.wrongArea')}
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={() => run(status.where)} loading={busy}>
                {t('vizDetect.again')}
              </Button>
            </div>
          )}
        </>
      )}
      {status.kind === 'failed' && (
        <>
          <Alert tone="warning">{t(`vizDetect.failed.${status.reason}` as 'vizDetect.failed.failed')}</Alert>
          {status.where === 'device' ? server : null}
          <p className="text-sm text-text-muted">{t('vizDetect.manual')}</p>
        </>
      )}
    </section>
  );
}

/** A detected area, tinted, over the photo. */
export function MaskPreview({ mask }: { mask: BinaryMask }) {
  const ref = React.useRef<HTMLCanvasElement>(null);
  React.useEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.width = mask.width;
    c.height = mask.height;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(mask.width, mask.height);
    for (let i = 0; i < mask.data.length; i++) {
      if (!mask.data[i]) continue;
      img.data[i * 4] = 232;
      img.data[i * 4 + 1] = 120;
      img.data[i * 4 + 2] = 20;
      img.data[i * 4 + 3] = 110;
    }
    ctx.putImageData(img, 0, 0);
  }, [mask]);
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 size-full" />;
}

export type AreaTool = 'add' | 'remove' | null;

/** Tap layer over the photo for the add/remove tools; reports taps as photo fractions. */
export function TapLayer({ onTap, label }: { onTap: (x: number, y: number) => void; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      className="absolute inset-0 size-full cursor-crosshair"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        onTap((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
      }}
    />
  );
}

export function AreaTools({
  kind,
  hasMask,
  canRefine,
  tool,
  onTool,
  onClear,
  busy,
  error,
}: {
  kind: SurfaceKind;
  hasMask: boolean;
  canRefine: boolean;
  tool: AreaTool;
  onTool: (t: AreaTool) => void;
  onClear: () => void;
  busy: boolean;
  error: boolean;
}) {
  const t = useTranslations();
  if (!hasMask) return null;
  return (
    <div className="space-y-2" aria-busy={busy}>
      <p className="text-sm font-semibold">{t(`vizDetect.areaTitle.${kind}`)}</p>
      {canRefine ? (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label={t('vizDetect.toolsLabel')}>
            <Button
              size="sm"
              variant={tool === 'add' ? 'soft' : 'secondary'}
              aria-pressed={tool === 'add'}
              onClick={() => onTool(tool === 'add' ? null : 'add')}
            >
              <Plus />
              {t('vizDetect.add')}
            </Button>
            <Button
              size="sm"
              variant={tool === 'remove' ? 'soft' : 'secondary'}
              aria-pressed={tool === 'remove'}
              onClick={() => onTool(tool === 'remove' ? null : 'remove')}
            >
              <Eraser />
              {t('vizDetect.remove')}
            </Button>
          </div>
          {tool && <p className="text-sm text-text-muted">{t(`vizDetect.tapHint.${tool}`)}</p>}
          {busy && (
            <p className="text-sm" role="status">
              {t('vizDetect.updating')}
            </p>
          )}
          {error && <Alert tone="warning">{t('vizDetect.refineFailed')}</Alert>}
        </>
      ) : (
        <p className="text-sm text-text-muted">{t('vizDetect.refineNeedsRun')}</p>
      )}
      <Button size="sm" variant="ghost" onClick={onClear}>
        <Trash2 />
        {t('vizDetect.clear')}
      </Button>
    </div>
  );
}
