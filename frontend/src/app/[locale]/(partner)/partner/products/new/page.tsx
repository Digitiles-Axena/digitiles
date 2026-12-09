'use client';
import { useTranslations } from 'next-intl';
import { useMutation } from '@tanstack/react-query';
import { partnerService } from '@/services/partner';
import { isReal } from '@/services/real/config';
import { LiveListingForm } from '@/components/partner/live-listing-form';
import { ApiError } from '@/services/http';
import { useFormat } from '@/hooks/use-format';
import { useRouter } from '@/i18n/navigation';
import { PageHeader } from '@/components/domain/blocks';
import { ProductEditor } from '@/components/partner/product-form';
import { Alert } from '@/components/ui/feedback';
import { plain } from '@/lib/utils';
import type { ProductForm } from '@/contracts/forms';

export default function NewProduct() {
  const t = useTranslations();
  const f = useFormat();
  const router = useRouter();
  const m = useMutation({
    mutationFn: (v: ProductForm) =>
      partnerService.createProduct({
        ...v,
        pricePerBox: Math.round(v.pricePerBox * 100),
        descriptionBn: plain(v.descriptionBn ?? ''),
        descriptionEn: plain(v.descriptionEn ?? ''),
      }),
    onSuccess: (p) => router.push(`/partner/products/${p.id}`),
  });
  return (
    <div>
      <PageHeader
        title={t('partner.addProduct')}
        subtitle={t('partner.newProductSub')}
        crumbs={[{ label: t('ws.products'), href: '/partner/products' }, { label: t('partner.addProduct') }]}
      />
      {m.isError && (
        <Alert tone="error" className="mb-4">
          {m.error instanceof ApiError ? f.tx(m.error.text) : t('states.error')}
        </Alert>
      )}
      {isReal('partner-listings') ? (
        <LiveListingForm />
      ) : (
        <ProductEditor
          onSubmit={(v) => m.mutate(v)}
          pending={m.isPending}
          submitLabel={t('partner.saveDraft')}
        />
      )}
    </div>
  );
}
