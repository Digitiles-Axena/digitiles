'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import type { AssetStatus, VisualizerAsset } from '@/contracts';
import { useFormat } from '@/hooks/use-format';
import { Badge } from '@/components/ui/badge';
import { TilePreview } from './tile-preview';

const TONE: Record<AssetStatus, 'verified' | 'pending' | 'rejected' | 'neutral'> = {
  approved: 'verified',
  pending: 'pending',
  rejected: 'rejected',
  draft: 'neutral',
};

export function AssetStatusBadge({ status }: { status: AssetStatus }) {
  const t = useTranslations();
  return <Badge tone={TONE[status]}>{t(`vizAssets.status.${status}`)}</Badge>;
}

/** One texture: faces, tiled preview, size, surfaces, source, review note. Actions go in `children`. */
export function AssetCard({
  asset,
  showProduct = true,
  children,
}: {
  asset: VisualizerAsset;
  showProduct?: boolean;
  children?: React.ReactNode;
}) {
  const t = useTranslations();
  const f = useFormat();
  return (
    <article className="card space-y-3 p-4" data-testid="viz-asset" data-status={asset.status}>
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          {showProduct && (
            <h3 className="text-md font-semibold">
              {asset.product?.name ?? t('vizAssets.unknownProduct')}
              {asset.product?.brand ? ` · ${asset.product.brand}` : ''}
            </h3>
          )}
          <p className="text-sm text-text-muted">
            {f.digits(`${asset.widthMm} x ${asset.lengthMm}`)} {t('vizAssets.mm')} ·{' '}
            {asset.surfaces.map((s) => t(`vizAssets.surface.${s}`)).join(', ')}
            {asset.finish ? ` · ${asset.finish}` : ''}
          </p>
        </div>
        <AssetStatusBadge status={asset.status} />
      </header>
      <div className="grid gap-3 md:grid-cols-[1fr_auto]">
        <ul className="flex flex-wrap gap-2" aria-label={t('vizAssets.faces')}>
          {asset.faces.map((face) => (
            <li key={face.key}>
              {/* eslint-disable-next-line @next/next/no-img-element -- texture URL (R2 or mock store) */}
              <img
                src={face.url}
                alt={t('vizAssets.faceN', { n: face.index + 1 })}
                className="h-20 w-auto rounded-ctl border border-border"
                loading="lazy"
              />
            </li>
          ))}
        </ul>
        <TilePreview faces={asset.faces} className="md:w-64" />
      </div>
      <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
        <div>
          <dt className="inline text-text-muted">{t('vizAssets.source')}: </dt>
          <dd className="inline">
            {t(`vizAssets.sources.${asset.source}`)}
            {asset.sourceRef ? ` (${asset.sourceRef})` : ''}
          </dd>
        </div>
        {asset.uploaderName && (
          <div>
            <dt className="inline text-text-muted">{t('vizAssets.uploadedBy')}: </dt>
            <dd className="inline">{asset.uploaderName}</dd>
          </div>
        )}
        <div>
          <dt className="inline text-text-muted">{t('vizAssets.updated')}: </dt>
          <dd className="inline">{f.date(asset.updatedAt)}</dd>
        </div>
        <div>
          <dt className="inline text-text-muted">{t('vizAssets.rotation')}: </dt>
          <dd className="inline">{asset.allowRotation ? t('vizAssets.yes') : t('vizAssets.no')}</dd>
        </div>
      </dl>
      {asset.reviewNote && (
        <p className="rounded-ctl bg-fill-subtle p-2 text-sm">
          <span className="font-semibold">{t('vizAssets.reviewNote')}: </span>
          {asset.reviewNote}
        </p>
      )}
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </article>
  );
}
