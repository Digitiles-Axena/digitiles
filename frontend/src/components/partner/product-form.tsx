'use client';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { productSchema, type ProductForm } from '@/contracts/forms';
import { useBrands, useCategories } from '@/hooks/use-api';
import { useFormat } from '@/hooks/use-format';
import { Field } from '@/components/ui/field';
import { Input, Select, Textarea } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { FINISHES } from '@/lib/geo';

const NUM = ['thicknessMm', 'piecesPerBox', 'coveragePerBoxSqft', 'weightPerBoxKg', 'pricePerBox'] as const;
const TEXT = ['size', 'usage', 'origin', 'waterAbsorption', 'pei', 'slipResistance'] as const;

/** Product editor; every spec listed here is required before a product can be submitted for review. */
export function ProductEditor({
  initial,
  onSubmit,
  pending,
  submitLabel,
}: {
  initial?: Partial<ProductForm>;
  onSubmit: (v: ProductForm) => void;
  pending?: boolean;
  submitLabel: string;
}) {
  const t = useTranslations();
  const f = useFormat();
  const cats = useCategories();
  const brands = useBrands();
  const form = useForm<ProductForm>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      nameBn: '',
      nameEn: '',
      categoryId: '',
      brandId: '',
      size: '',
      finish: 'matt',
      usage: '',
      origin: '',
      waterAbsorption: '',
      pei: '',
      slipResistance: '',
      descriptionBn: '',
      descriptionEn: '',
      ...initial,
    },
  });
  const e = form.formState.errors;
  return (
    <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="card grid gap-4 p-5 sm:grid-cols-2">
      <Field id="pf-nbn" label={t('partner.form.nameBn')} error={e.nameBn?.message} required>
        <Input lang="bn" {...form.register('nameBn')} />
      </Field>
      <Field id="pf-nen" label={t('partner.form.nameEn')} error={e.nameEn?.message} required>
        <Input lang="en" {...form.register('nameEn')} />
      </Field>
      <Field id="pf-cat" label={t('market.category')} error={e.categoryId?.message} required>
        <Select {...form.register('categoryId')}>
          <option value="">{t('form.choose')}</option>
          {cats.data?.items.map((c) => (
            <option key={c.id} value={c.id}>
              {f.tx(c.name)}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="pf-brand" label={t('market.brand')} error={e.brandId?.message} required>
        <Select {...form.register('brandId')}>
          <option value="">{t('form.choose')}</option>
          {brands.data?.items.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="pf-finish" label={t('market.finish')} error={e.finish?.message} required>
        <Select {...form.register('finish')}>
          {FINISHES.map((x) => (
            <option key={x} value={x}>
              {t(`taxonomy.finish.${x}`)}
            </option>
          ))}
        </Select>
      </Field>
      {TEXT.map((k) => (
        <Field key={k} id={`pf-${k}`} label={t(`partner.form.${k}`)} error={e[k]?.message} required>
          <Input {...form.register(k)} />
        </Field>
      ))}
      {NUM.map((k) => (
        <Field
          key={k}
          id={`pf-${k}`}
          label={t(`partner.form.${k}`)}
          hint={k === 'pricePerBox' ? t('partner.form.priceHint') : undefined}
          error={e[k]?.message}
          required
        >
          <Input type="number" inputMode="decimal" step="any" {...form.register(k)} />
        </Field>
      ))}
      <Field id="pf-dbn" label={t('partner.form.descriptionBn')} className="sm:col-span-2">
        <Textarea rows={3} lang="bn" {...form.register('descriptionBn')} />
      </Field>
      <Field id="pf-den" label={t('partner.form.descriptionEn')} className="sm:col-span-2">
        <Textarea rows={3} lang="en" {...form.register('descriptionEn')} />
      </Field>
      <Button type="submit" loading={pending} className="sm:col-span-2 sm:w-fit">
        {submitLabel}
      </Button>
    </form>
  );
}
