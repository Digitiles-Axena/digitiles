import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PartnerDirectory } from '@/components/directory/partner-list';
import { TransportEstimator } from '@/components/home/transport-estimator';

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params; setRequestLocale(locale);
  const t = await getTranslations('home.ecosystem.steps.transport');
  return (<>
    <div className="container pt-6">
      <h1 className="text-xl font-bold">{t('title')}</h1>
      <p className="mt-1 max-w-3xl text-text-muted">{t('body')}</p>
      <TransportEstimator />
    </div>
    <PartnerDirectory type="transport" />
  </>);
}
