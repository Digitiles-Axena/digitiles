'use client';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { callbackSchema, type CallbackForm as F } from '@/contracts/forms';
import { leadService } from '@/services/content';
import { Field } from '@/components/ui/field';
import { Input, Select } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { DISTRICTS } from '@/lib/geo';
import { useFormat } from '@/hooks/use-format';

export function CallbackForm({ onDone, inline }: { onDone?: () => void; inline?: boolean }) {
  const t = useTranslations();
  const f = useFormat();
  const form = useForm<F>({
    resolver: zodResolver(callbackSchema),
    defaultValues: { name: '', phone: '', district: '', preferredTime: 'morning' },
  });
  const m = useMutation({
    mutationFn: leadService.create,
    onSuccess: () => {
      form.reset();
      setTimeout(() => onDone?.(), 1500);
    },
  });
  const e = form.formState.errors;
  if (m.isSuccess)
    return (
      <Alert tone="success" title={t('callback.thanks')}>
        {t('callback.thanksBody')}
      </Alert>
    );
  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((v) => m.mutate(v))}
      className={inline ? 'grid gap-3 md:grid-cols-5 md:items-end' : 'space-y-3'}
    >
      <Field id="cb-name" label={t('form.name')} error={e.name?.message} required>
        <Input autoComplete="name" {...form.register('name')} />
      </Field>
      <Field id="cb-phone" label={t('form.mobile')} error={e.phone?.message} required>
        <Input
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="01XXXXXXXXX"
          {...form.register('phone')}
        />
      </Field>
      <Field id="cb-district" label={t('form.district')} error={e.district?.message} required>
        <Select {...form.register('district')}>
          <option value="">{t('form.choose')}</option>
          {DISTRICTS.map((d) => (
            <option key={d.id} value={d.id}>
              {d[f.locale]}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="cb-time" label={t('callback.time')}>
        <Select {...form.register('preferredTime')}>
          {(['morning', 'afternoon', 'evening'] as const).map((s) => (
            <option key={s} value={s}>
              {t(`slot.${s}`)}
            </option>
          ))}
        </Select>
      </Field>
      <Button type="submit" loading={m.isPending} block={!inline}>
        {t('callback.submit')}
      </Button>
      {m.isError && (
        <Alert tone="error" className="md:col-span-5">
          {t('states.error')}
        </Alert>
      )}
    </form>
  );
}
