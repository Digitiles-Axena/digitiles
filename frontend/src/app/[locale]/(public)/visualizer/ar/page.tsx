'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Camera, CameraOff, MonitorSmartphone, ScanLine, Smartphone, WifiOff } from 'lucide-react';
import { PageHeader } from '@/components/domain/blocks';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { Badge } from '@/components/ui/badge';
import { Link } from '@/i18n/navigation';

type ArState =
  | 'idle'
  | 'checking'
  | 'unsupported'
  | 'insecure'
  | 'denied'
  | 'no_camera'
  | 'scanning'
  | 'no_surface'
  | 'offline';

/**
 * AR is staged honestly: we check real capabilities and show a specific, actionable state for every failure.
 * Placement on a detected surface is not shipped yet; the scanning state says so.
 */
export default function ArPage() {
  const t = useTranslations();
  const [state, setState] = React.useState<ArState>('idle');
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  React.useEffect(() => () => streamRef.current?.getTracks().forEach((x) => x.stop()), []);
  const start = async () => {
    setState('checking');
    if (!navigator.onLine) return setState('offline');
    if (!window.isSecureContext) return setState('insecure');
    if (!navigator.mediaDevices?.getUserMedia) return setState('unsupported');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setState('scanning');
      setTimeout(() => setState((s) => (s === 'scanning' ? 'no_surface' : s)), 6000);
    } catch (e) {
      const name = (e as DOMException).name;
      setState(
        name === 'NotAllowedError' ? 'denied' : name === 'NotFoundError' ? 'no_camera' : 'unsupported',
      );
    }
  };
  const ICON: Record<ArState, React.ElementType> = {
    idle: Smartphone,
    checking: ScanLine,
    unsupported: MonitorSmartphone,
    insecure: MonitorSmartphone,
    denied: CameraOff,
    no_camera: CameraOff,
    scanning: ScanLine,
    no_surface: ScanLine,
    offline: WifiOff,
  };
  const Icon = ICON[state];
  return (
    <div className="container max-w-3xl pb-20 pt-6">
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            {t('ar.title')}
            <Badge tone="pending">{t('staged.badge')}</Badge>
          </span>
        }
        subtitle={t('ar.subtitle')}
        crumbs={[{ label: t('viz.title'), href: '/visualizer' }, { label: 'AR' }]}
      />
      <div className="relative overflow-hidden rounded-card border border-border bg-navy">
        <video
          ref={videoRef}
          playsInline
          muted
          className={
            state === 'scanning' || state === 'no_surface' ? 'aspect-video w-full object-cover' : 'hidden'
          }
          aria-label={t('ar.camera')}
        />
        {!(state === 'scanning' || state === 'no_surface') && (
          <div className="grid aspect-video place-items-center text-white">
            <Icon className="size-14 opacity-80" aria-hidden />
          </div>
        )}
      </div>
      <div className="mt-4 space-y-3" aria-live="polite" data-testid="ar-state" data-state={state}>
        {state === 'idle' && (
          <>
            <p className="text-base">{t('ar.intro')}</p>
            <Button size="lg" onClick={start}>
              <Camera />
              {t('ar.start')}
            </Button>
          </>
        )}
        {state === 'checking' && <p>{t('ar.checking')}</p>}
        {state !== 'idle' && state !== 'checking' && (
          <Alert tone={state === 'scanning' ? 'info' : 'warning'} title={t(`ar.states.${state}.title`)}>
            {t(`ar.states.${state}.body`)}
          </Alert>
        )}
        {state !== 'idle' && state !== 'checking' && state !== 'scanning' && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={start}>
              {t('actions.retry')}
            </Button>
            <Button asChild>
              <Link href="/visualizer?mode=3d">{t('ar.fallback')}</Link>
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
