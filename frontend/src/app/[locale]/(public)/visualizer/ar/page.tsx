'use client';
import * as React from 'react';
import { Suspense } from 'react';
import { flushSync } from 'react-dom';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Box, Camera, ImageIcon, MonitorSmartphone, ScanLine, Smartphone, WifiOff } from 'lucide-react';
import { PageHeader } from '@/components/domain/blocks';
import { ListSkeleton } from '@/components/domain/states';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { Link } from '@/i18n/navigation';
import { useSession } from '@/hooks/use-session';
import { reportError } from '@/lib/error-reporting';
import { ROOM_TYPES, defaultDesign, type RoomDesign, type RoomType } from '@/domain/room';
import {
  checkLiveAr,
  grantedFeatures,
  requestArSession,
  startErrorOf,
  type ArFeatures,
  type ArSupport,
} from '@/lib/live-ar';
import { suits } from '@/components/visualizer/room/viz-products';
import { useVizProducts } from '@/components/visualizer/room/use-viz-products';
import type { ArStatus, LiveArEngine } from '@/components/visualizer/ar/ar-engine';
import { LiveArOverlay } from '@/components/visualizer/ar/live-ar-overlay';

type Run = 'idle' | 'starting' | 'running' | 'denied' | 'failed' | 'ended';
type Shown = ArSupport | 'checking' | Exclude<Run, 'idle' | 'starting' | 'running'>;

const loadEngine = () => import('@/components/visualizer/ar/ar-engine');

/**
 * Live AR (documentation/visualizer/03-ar-spec.md, "A. Live AR"): a WebXR `immersive-ar` session on the floor,
 * behind capability checks. Every failure explains itself and leads to photo mode.
 */
function LiveAr() {
  const t = useTranslations();
  const sp = useSearchParams();
  const { signedIn } = useSession();
  const productParam = sp.get('product');
  const roomParam = sp.get('room');
  const roomType: RoomType = (ROOM_TYPES as readonly string[]).includes(roomParam ?? '')
    ? (roomParam as RoomType)
    : 'living';
  const products = useVizProducts(productParam);

  const [support, setSupport] = React.useState<ArSupport | 'checking'>('checking');
  const [run, setRun] = React.useState<Run>('idle');
  const [status, setStatus] = React.useState<ArStatus | null>(null);
  const [features, setFeatures] = React.useState<ArFeatures | null>(null);
  const [engine, setEngine] = React.useState<LiveArEngine | null>(null);
  const [design, setDesign] = React.useState<RoomDesign | null>(null);
  // The first tile when none was asked for: not counted as tried.
  const [autoIds, setAutoIds] = React.useState<string[]>([]);
  const overlayRef = React.useRef<HTMLDivElement>(null);
  const stageRef = React.useRef<HTMLDivElement>(null);
  const engineRef = React.useRef<LiveArEngine | null>(null);
  const enginePromise = React.useRef<ReturnType<typeof loadEngine> | null>(null);

  const check = React.useCallback(() => {
    setSupport('checking');
    void checkLiveAr().then((s) => {
      setSupport(s);
      // Fetch the AR code early, so the session starts quickly after the tap.
      if (s === 'ready') enginePromise.current ??= loadEngine();
    });
  }, []);
  React.useEffect(check, [check]);
  React.useEffect(() => () => void engineRef.current?.end(), []);

  // The first floor tile: the product asked for, or the first that suits a floor.
  React.useEffect(() => {
    if (design || !products.ready) return;
    const req = products.requested;
    const floorId =
      req && suits(req, 'floor')
        ? req.card.id
        : (products.floorList.find((p) => suits(p, 'floor'))?.card.id ?? null);
    setAutoIds(floorId && floorId !== req?.card.id ? [floorId] : []);
    setDesign(defaultDesign(roomType, floorId, null));
  }, [design, products.ready, products.requested, products.floorList, roomType]);

  // Taps on the controls must not also mark the floor.
  React.useEffect(() => {
    const root = overlayRef.current;
    if (!root) return;
    const stop = (e: Event) => {
      if ((e.target as Element | null)?.closest?.('[data-ar-ui]')) e.preventDefault();
    };
    root.addEventListener('beforexrselect', stop);
    return () => root.removeEventListener('beforexrselect', stop);
  }, []);

  const start = async () => {
    const xr = navigator.xr;
    const overlay = overlayRef.current;
    const stage = stageRef.current;
    if (!xr || !overlay || !stage) return;
    // The overlay must be on screen before the session starts.
    flushSync(() => {
      setStatus(null);
      setRun('starting');
    });
    let session: XRSession;
    try {
      session = await requestArSession(xr, overlay);
    } catch (e) {
      if (startErrorOf(e) === 'failed') reportError(e, { area: 'live-ar' });
      setRun(startErrorOf(e));
      return;
    }
    try {
      const { LiveArEngine } = await (enginePromise.current ??= loadEngine());
      const granted = grantedFeatures(session);
      const e = await LiveArEngine.create({
        session,
        features: granted,
        stage,
        onStatus: setStatus,
        onEnd: () => {
          engineRef.current = null;
          setEngine(null);
          setRun('ended');
        },
      });
      engineRef.current = e;
      setEngine(e);
      setFeatures(granted);
      setRun('running');
    } catch (e) {
      reportError(e, { area: 'live-ar' });
      await session.end().catch(() => undefined);
      setRun('failed');
    }
  };

  const live = run === 'starting' || run === 'running';
  const shown: Shown = run === 'idle' || run === 'starting' || run === 'running' ? support : run;
  const qs = new URLSearchParams();
  if (productParam) qs.set('product', productParam);
  if (roomParam) qs.set('room', roomType);
  const photoHref = `/visualizer?mode=photo${qs.size ? `&${qs}` : ''}`;
  const roomHref = `/visualizer${qs.size ? `?${qs}` : ''}`;
  const ICON: Record<Shown, React.ElementType> = {
    checking: ScanLine,
    ready: Smartphone,
    disabled: MonitorSmartphone,
    offline: WifiOff,
    insecure: MonitorSmartphone,
    unsupported: MonitorSmartphone,
    denied: Camera,
    failed: MonitorSmartphone,
    ended: Smartphone,
  };
  const Icon = ICON[shown];
  const fallbacks = (
    <div className="flex flex-wrap gap-2">
      <Button asChild>
        <Link href={photoHref}>
          <ImageIcon />
          {t('ar.toPhoto')}
        </Link>
      </Button>
      <Button variant="secondary" asChild>
        <Link href={roomHref}>
          <Box />
          {t('ar.to3d')}
        </Link>
      </Button>
    </div>
  );

  return (
    <>
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="grid aspect-video place-items-center rounded-card border border-border bg-navy text-white">
          <Icon className="size-14 opacity-80" aria-hidden />
        </div>
        <div className="space-y-4" aria-live="polite" data-testid="ar-state" data-state={live ? run : shown}>
          {shown === 'checking' && <p>{t('ar.checking')}</p>}
          {shown === 'ready' && (
            <>
              <p className="text-base">{t('ar.intro')}</p>
              <ol className="list-decimal space-y-1 pl-5 text-sm">
                <li>{t('ar.steps.scan')}</li>
                <li>{t('ar.steps.mark')}</li>
                <li>{t('ar.steps.tiles')}</li>
              </ol>
              {!signedIn && <p className="text-sm text-text-muted">{t('ar.signInHint')}</p>}
              <Button
                size="lg"
                onClick={() => void start()}
                disabled={live || !design}
                data-testid="ar-start"
              >
                <Camera />
                {run === 'starting' ? t('ar.starting') : t('ar.start')}
              </Button>
              <p className="text-sm text-text-muted">{t('ar.devices')}</p>
            </>
          )}
          {shown !== 'checking' && shown !== 'ready' && (
            <>
              <Alert tone={shown === 'ended' ? 'info' : 'warning'} title={t(`ar.states.${shown}.title`)}>
                {t(`ar.states.${shown}.body`)}
              </Alert>
              {(shown === 'denied' || shown === 'failed' || shown === 'ended') && (
                <Button variant="secondary" onClick={() => void start()} disabled={!design}>
                  <Camera />
                  {shown === 'ended' ? t('ar.startAgain') : t('actions.retry')}
                </Button>
              )}
              {shown === 'offline' && (
                <Button variant="secondary" onClick={check}>
                  {t('actions.retry')}
                </Button>
              )}
              {fallbacks}
            </>
          )}
        </div>
      </div>
      {/* The renderer's canvas (seen only where the page itself shows), and the overlay shown over the camera. */}
      <div ref={stageRef} className={live ? 'fixed inset-0 z-[60] bg-black' : 'hidden'} aria-hidden />
      <div ref={overlayRef} className={live ? 'fixed inset-0 z-[61]' : 'hidden'}>
        {run === 'running' && engine && features && design && (
          <LiveArOverlay
            engine={engine}
            status={status}
            features={features}
            products={products}
            design={design}
            onDesign={setDesign}
            autoProductIds={autoIds}
          />
        )}
        {run === 'starting' && (
          <p className="m-3 inline-block rounded-pill bg-black/65 px-3 py-1.5 text-sm text-white">
            {t('ar.starting')}
          </p>
        )}
      </div>
    </>
  );
}

export default function ArPage() {
  const t = useTranslations();
  return (
    <div className="container max-w-5xl pb-20 pt-6">
      <PageHeader
        title={t('ar.title')}
        subtitle={t('ar.subtitle')}
        crumbs={[{ label: t('viz.title'), href: '/visualizer' }, { label: t('ar.title') }]}
      />
      <Suspense fallback={<ListSkeleton />}>
        <LiveAr />
      </Suspense>
    </div>
  );
}
