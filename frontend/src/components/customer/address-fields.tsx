'use client';
import { useTranslations } from 'next-intl';
import type { UseFormReturn } from 'react-hook-form';
import type { AddressForm } from '@/contracts/forms';
import { useFormat } from '@/hooks/use-format';
import { Field } from '@/components/ui/field';
import { Input, Select } from '@/components/ui/input';
import { DISTRICTS } from '@/lib/geo';

export function AddressFields({ form, prefix = 'a' }: { form: UseFormReturn<AddressForm>; prefix?: string }) {
  const t = useTranslations();
  const f = useFormat();
  const e = form.formState.errors;
  return (
    <>
      <Field id={`${prefix}-label`} label={t('address.label')} error={e.label?.message} required>
        <Input placeholder={t('address.labelPh')} {...form.register('label')} />
      </Field>
      <Field id={`${prefix}-rec`} label={t('address.recipient')} error={e.recipient?.message} required>
        <Input autoComplete="name" {...form.register('recipient')} />
      </Field>
      <Field id={`${prefix}-phone`} label={t('form.mobile')} error={e.phone?.message} required>
        <Input type="tel" autoComplete="tel" {...form.register('phone')} />
      </Field>
      <Field id={`${prefix}-district`} label={t('form.district')} error={e.district?.message} required>
        <Select {...form.register('district')}>
          <option value="">{t('form.choose')}</option>
          {DISTRICTS.map((d) => (
            <option key={d.id} value={d.id}>
              {d[f.locale]}
            </option>
          ))}
        </Select>
      </Field>
      <Field id={`${prefix}-area`} label={t('form.area')} error={e.area?.message} required>
        <Input {...form.register('area')} />
      </Field>
      <Field id={`${prefix}-line`} label={t('address.line')} error={e.line?.message} required>
        <Input autoComplete="street-address" {...form.register('line')} />
      </Field>
    </>
  );
}
