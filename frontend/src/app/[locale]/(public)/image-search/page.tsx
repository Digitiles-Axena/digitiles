'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useMutation } from '@tanstack/react-query';
import { ImageUp } from 'lucide-react';
import { catalogService } from '@/services/catalog';
import { PageHeader } from '@/components/domain/blocks';
import { ProductCard } from '@/components/domain/product-card';
import { Alert } from '@/components/ui/feedback';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { UPLOAD_LIMITS } from '@/contracts/forms';

/** Image search is staged: the UI accepts a photo and shows text-search fallbacks until the model ships. */
export default function ImageSearchPage() {
  const t = useTranslations();
  const [error, setError] = React.useState<string | null>(null);
  const [preview, setPreview] = React.useState<string | null>(null);
  const m = useMutation({ mutationFn: (name: string) => catalogService.imageSearch(name) });
  React.useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  const onFile = (file?: File) => {
    setError(null);
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return setError(t('upload.badType'));
    if (file.size > UPLOAD_LIMITS.maxBytes) return setError(t('upload.tooLarge'));
    setPreview(URL.createObjectURL(file));
    m.mutate(file.name);
  };
  return (
    <div className="container max-w-4xl pb-20 pt-6">
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            {t('imageSearch.title')}
            <Badge tone="pending">{t('staged.badge')}</Badge>
          </span>
        }
        subtitle={t('imageSearch.subtitle')}
        crumbs={[{ label: t('nav.home'), href: '/' }, { label: t('imageSearch.title') }]}
      />
      <label className="card flex cursor-pointer flex-col items-center gap-3 border-dashed p-10 text-center hover:border-primary">
        <ImageUp className="size-10 text-primary" aria-hidden />
        <span className="font-semibold">{t('imageSearch.drop')}</span>
        <span className="text-sm text-text-muted">{t('imageSearch.limits')}</span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          className="sr-only"
          onChange={(e) => onFile(e.target.files?.[0])}
        />
      </label>
      {error && (
        <Alert tone="error" className="mt-4">
          {error}
        </Alert>
      )}
      {preview && (
        // eslint-disable-next-line @next/next/no-img-element -- local object URL preview, never uploaded
        <img
          src={preview}
          alt={t('imageSearch.preview')}
          className="mt-4 max-h-60 rounded-card border border-border object-contain"
        />
      )}
      {m.data && (
        <div className="mt-6 space-y-4">
          <Alert tone="info" title={t('imageSearch.stagedTitle')}>
            {t('imageSearch.stagedBody')}
          </Alert>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {m.data.items.map((p) => (
              <ProductCard key={p.id} p={p} />
            ))}
          </div>
          <Button asChild variant="secondary">
            <Link href="/marketplace">{t('imageSearch.browse')}</Link>
          </Button>
        </div>
      )}
    </div>
  );
}
