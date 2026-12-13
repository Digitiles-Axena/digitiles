'use client';
import { useTranslations } from 'next-intl';
import { PageHeader } from '@/components/domain/blocks';
import { ImageSearch } from '@/components/image-search/image-search';

/** Search by image: tiles that look like the customer's photo, matched on the device (the photo is never uploaded). */
export default function ImageSearchPage() {
  const t = useTranslations();
  return (
    <div className="container max-w-5xl pb-20 pt-6">
      <PageHeader
        title={t('imageSearch.title')}
        subtitle={t('imageSearch.subtitle')}
        crumbs={[{ label: t('nav.home'), href: '/' }, { label: t('imageSearch.title') }]}
      />
      <ImageSearch />
    </div>
  );
}
