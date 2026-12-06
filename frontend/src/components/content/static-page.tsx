import { getTranslations } from 'next-intl/server';
import { PageHeader } from '@/components/domain/blocks';

/** Static, translated long-form page: `pages.<key>.title`, `.subtitle`, `.sections.s1..sN.{h,p}`. */
export async function StaticPage({
  k,
  sections,
  children,
}: {
  k: 'terms' | 'privacy' | 'about' | 'careers';
  sections: number;
  children?: React.ReactNode;
}) {
  const t = await getTranslations();
  return (
    <div className="container max-w-3xl pb-20 pt-6">
      <PageHeader
        title={t(`pages.${k}.title`)}
        subtitle={t(`pages.${k}.subtitle`)}
        crumbs={[{ label: t('nav.home'), href: '/' }, { label: t(`pages.${k}.title`) }]}
      />
      <div className="space-y-6">
        {Array.from({ length: sections }, (_, i) => `s${i + 1}`).map((s) => (
          <section key={s}>
            <h2 className="text-lg">{t(`pages.${k}.sections.${s}.h` as 'pages.terms.sections.s1.h')}</h2>
            <p className="mt-1.5 text-base leading-relaxed text-text-muted">
              {t(`pages.${k}.sections.${s}.p` as 'pages.terms.sections.s1.p')}
            </p>
          </section>
        ))}
        {children}
      </div>
    </div>
  );
}
