'use client';
import { useTranslations } from 'next-intl';
import { PageHeader } from '@/components/domain/blocks';
import { VizStatsView } from '@/components/visualizer/stats/viz-stats-view';

export default function PartnerVisualizerStats() {
  const t = useTranslations();
  return (
    <div className="space-y-4">
      <PageHeader
        title={t('ws.vizStats')}
        subtitle={t('vizStats.partnerSub')}
        crumbs={[{ label: t('ws.analytics'), href: '/partner/analytics' }, { label: t('ws.vizStats') }]}
      />
      <VizStatsView scope="partner" />
    </div>
  );
}
