import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHeader } from '@/components/domain/blocks';
import { Ecosystem } from '@/components/home/ecosystem';

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params; setRequestLocale(locale);
  const t = await getTranslations('home.ecosystem');
  const nav = await getTranslations();
  return (<div className="container pb-20 pt-6">
    <PageHeader title={t('aiTitle')} subtitle={t('aiBody')} crumbs={[{ label: nav('nav.home'), href: '/' }, { label: t('aiTitle') }]} />
    <Ecosystem />
  </div>);
}
