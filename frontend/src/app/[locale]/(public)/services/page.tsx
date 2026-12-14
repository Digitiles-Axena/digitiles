import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Calculator, Eye, FileText, HardHat, Layers, Sofa, Sparkles, Truck, Wrench } from 'lucide-react';
import { PageHeader } from '@/components/domain/blocks';
import { Badge } from '@/components/ui/badge';
import { Link } from '@/i18n/navigation';

const SERVICES = [
  ['rfq', '/rfq/new', FileText, false],
  ['pros', '/professionals', HardHat, false],
  ['calculator', '/calculator', Calculator, false],
  ['visualizer', '/visualizer', Eye, false],
  ['transport', '/transport', Truck, false],
  ['ai', '/assistant', Sparkles, true],
  ['ecosystem', '/ecosystem', Layers, false],
  ['interior', '/interior', Sofa, false],
  ['workers', '/workers', Wrench, false],
] as const;

export default async function ServicesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  return (
    <div className="container pb-20 pt-6">
      <PageHeader
        title={t('services.title')}
        subtitle={t('services.subtitle')}
        crumbs={[{ label: t('nav.home'), href: '/' }, { label: t('services.title') }]}
      />
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {SERVICES.map(([k, href, Icon, beta]) => (
          <li key={k}>
            <Link href={href} className="card flex h-full flex-col gap-2 p-5 hover:border-primary">
              <Icon className="size-6 text-primary" aria-hidden />
              <p className="flex items-center gap-2 font-bold">
                {t(`services.items.${k}.title`)}
                {beta && <Badge tone="primary">{t('ai.beta')}</Badge>}
              </p>
              <p className="text-sm text-text-muted">{t(`services.items.${k}.body`)}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
