'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';

/** Per-km estimate: distance x confirmed standard rate. Rate is confirmed before booking (pilot), never haggled. */
export function TransportEstimator() {
  const t = useTranslations('home.ecosystem');
  const [km, setKm] = React.useState(10);
  const [rate, setRate] = React.useState(0);
  const total = Math.max(0, km) * Math.max(0, rate);
  return (
    <div className="card mt-4 grid gap-3 p-5 sm:grid-cols-3">
      <label className="text-sm font-semibold">{t('transportKm')}
        <input type="number" min={0} value={km} onChange={(e) => setKm(Number(e.target.value))} className="mt-1 w-full rounded-ctl border border-border bg-card px-3 py-2" />
      </label>
      <label className="text-sm font-semibold">{t('transportRate')}
        <input type="number" min={0} value={rate || ''} placeholder="৳ / km" onChange={(e) => setRate(Number(e.target.value))} className="mt-1 w-full rounded-ctl border border-border bg-card px-3 py-2" />
      </label>
      <div className="text-sm"><p className="font-semibold">{t('transportTotal')}</p>
        <p className="mt-2 text-lg font-bold">{total ? `৳${total.toLocaleString()}` : '—'}</p>
        <p className="text-text-muted">{t('transportNote')}</p></div>
    </div>
  );
}
