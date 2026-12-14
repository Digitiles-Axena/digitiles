import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHeader } from '@/components/domain/blocks';
import { Ecosystem } from '@/components/home/ecosystem';

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params; setRequestLocale(locale);
  const t = await getTranslations();
  return (<div className="container pb-20 pt-6">
    <PageHeader title={t('home.sections.ecosystem')} subtitle={t('home.ecosystem.body')} crumbs={[{ label: t('nav.home'), href: '/' }, { label: t('home.sections.ecosystem') }]} />
    <Ecosystem />
  </div>);
}
