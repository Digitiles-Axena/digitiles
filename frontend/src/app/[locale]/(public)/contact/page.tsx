import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Clock, MapPin } from 'lucide-react';
import { PageHeader, Section } from '@/components/domain/blocks';
import { SupportForm } from '@/components/content/support-form';
import { CallbackForm } from '@/components/domain/callback-form';

export default async function ContactPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  return (
    <div className="container pb-20 pt-6">
      <PageHeader
        title={t('contact.title')}
        subtitle={t('contact.subtitle')}
        crumbs={[{ label: t('nav.home'), href: '/' }, { label: t('contact.title') }]}
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="card p-5">
          <h2 className="mb-4 text-lg">{t('contact.write')}</h2>
          <SupportForm />
        </div>
        <aside className="space-y-4">
          <div className="card space-y-2 p-5 text-base">
            <p className="flex items-center gap-2">
              <MapPin className="size-4 text-primary" aria-hidden />
              {t('contact.address')}
            </p>
            <p className="flex items-center gap-2">
              <Clock className="size-4 text-primary" aria-hidden />
              {t('contact.hours')}
            </p>
            <p className="text-sm text-text-muted">{t('contact.placeholderNote')}</p>
          </div>
          <Section title={t('callback.title')} className="mt-0">
            <div className="card p-5">
              <CallbackForm />
            </div>
          </Section>
        </aside>
      </div>
    </div>
  );
}
