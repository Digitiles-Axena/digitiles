import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHeader } from '@/components/domain/blocks';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params; setRequestLocale(locale);
  const t = await getTranslations('home.ecosystem.steps.installation');
  const nav = await getTranslations();
  return (<div className="container pb-20 pt-6">
    <PageHeader title={t('title')} subtitle={t('body')} crumbs={[{ label: nav('nav.home'), href: '/' }, { label: t('title') }]} />
    <div className="flex flex-wrap gap-3">
      <Button asChild><Link href="/professionals?profession=skilled_worker">{t('title')}</Link></Button>
      <Button asChild variant="secondary"><Link href="/professionals?profession=mistri">{nav('home.directory.mistri')}</Link></Button>
      <Button asChild variant="secondary"><Link href="/register?role=professional">{nav('home.onboard.proCta')}</Link></Button>
    </div>
  </div>);
}
