'use client';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import type { z } from 'zod';
import { supportSchema } from '@/contracts/forms';
import { leadService } from '@/services/content';
import { Field } from '@/components/ui/field';
import { Input, Select, Textarea } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { plain } from '@/lib/utils';

type F = z.infer<typeof supportSchema>;

export function SupportForm() {
  const t = useTranslations();
  const form = useForm<F>({
    resolver: zodResolver(supportSchema),
    defaultValues: { topic: 'order', subject: '', message: '', contact: '' },
  });
  const m = useMutation({
    mutationFn: (v: F) => leadService.support({ ...v, subject: plain(v.subject), message: plain(v.message) }),
  });
  const e = form.formState.errors;
  if (m.isSuccess)
    return (
      <Alert tone="success" title={t('support.sent')}>
        {t('support.ticket', { id: m.data.ticket })}
      </Alert>
    );
  return (
    <form noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))} className="grid gap-4 sm:grid-cols-2">
      <Field id="s-topic" label={t('support.topic')}>
        <Select {...form.register('topic')}>
          {(['order', 'rfq', 'account', 'partner', 'other'] as const).map((x) => (
            <option key={x} value={x}>
              {t(`support.topics.${x}`)}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="s-contact" label={t('form.identifier')} error={e.contact?.message} required>
        <Input autoComplete="email" {...form.register('contact')} />
      </Field>
      <Field
        id="s-subject"
        label={t('support.subject')}
        error={e.subject?.message}
        required
        className="sm:col-span-2"
      >
        <Input {...form.register('subject')} />
      </Field>
      <Field
        id="s-message"
        label={t('support.message')}
        error={e.message?.message}
        required
        className="sm:col-span-2"
      >
        <Textarea rows={5} {...form.register('message')} />
      </Field>
      {m.isError && (
        <Alert tone="error" className="sm:col-span-2">
          {t('states.error')}
        </Alert>
      )}
      <Button type="submit" loading={m.isPending} className="sm:col-span-2 sm:w-fit">
        {t('support.submit')}
      </Button>
    </form>
  );
}
