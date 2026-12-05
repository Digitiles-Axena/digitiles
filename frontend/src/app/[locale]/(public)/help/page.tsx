import { getTranslations, setRequestLocale } from 'next-intl/server';
import { contentService } from '@/services/content';
import { PageHeader, Section } from '@/components/domain/blocks';
import { SupportForm } from '@/components/content/support-form';
import { tx } from '@/lib/utils';

export default async function HelpPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  const faqs = await contentService.posts('faq').catch(() => null);
  return (
    <div className="container max-w-3xl pb-20 pt-6">
      <PageHeader
        title={t('help.title')}
        subtitle={t('help.subtitle')}
        crumbs={[{ label: t('nav.home'), href: '/' }, { label: t('help.title') }]}
      />
      <Section title={t('help.faq')} className="mt-0">
        <div className="space-y-2">
          {(faqs?.items ?? []).map((f) => (
            <details key={f.id} className="card group p-4">
              <summary className="cursor-pointer list-none font-semibold marker:hidden">
                {tx(f.title, locale)}
              </summary>
              <p className="mt-2 text-base text-text-muted">{tx(f.body, locale)}</p>
            </details>
          ))}
        </div>
      </Section>
      <Section title={t('help.contactSupport')}>
        <div className="card p-5">
          <SupportForm />
        </div>
      </Section>
    </div>
  );
}
