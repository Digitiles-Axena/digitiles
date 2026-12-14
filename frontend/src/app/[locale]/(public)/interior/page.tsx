import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHeader } from '@/components/domain/blocks';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params; setRequestLocale(locale);
  const t = await getTranslations('home.ecosystem.steps.interior');
  const nav = await getTranslations();
  return (<div className="container pb-20 pt-6">
    <PageHeader title={t('title')} subtitle={t('body')} crumbs={[{ label: nav('nav.home'), href: '/' }, { label: t('title') }]} />
    <div className="flex flex-wrap gap-3">
      <Button asChild><Link href="/visualizer">{nav('nav.visualize')}</Link></Button>
      <Button asChild variant="secondary"><Link href="/professionals">{nav('home.findPro')}</Link></Button>
      <Button asChild variant="secondary"><Link href="/marketplace">{nav('nav.marketplace')}</Link></Button>
    </div>
  </div>);
}
