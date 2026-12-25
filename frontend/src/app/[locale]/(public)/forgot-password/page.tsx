'use client';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import type { z } from 'zod';
import { forgotSchema } from '@/contracts/forms';
import { authService } from '@/services/auth';
import { ApiError } from '@/services/http';
import { useFormat } from '@/hooks/use-format';
import { DEMO_HINTS } from '@/lib/demo';
import { Link } from '@/i18n/navigation';
import { AuthCard } from '@/components/auth/shared';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';

export default function ForgotPage() {
  const t = useTranslations();
  const f = useFormat();
  const form = useForm<z.infer<typeof forgotSchema>>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { identifier: '' },
  });
  const m = useMutation({ mutationFn: (v: { identifier: string }) => authService.forgot(v.identifier) });
  return (
    <AuthCard
      title={t('auth.forgotTitle')}
      subtitle={t('auth.forgotSub')}
      footer={
        <Link href="/login" className="font-semibold text-primary">
          {t('auth.backToLogin')}
        </Link>
      }
    >
      {m.isSuccess ? (
        <div className="space-y-4">
          <Alert tone="success">{t('auth.resetSent', { target: m.data.maskedTarget })}</Alert>
          {DEMO_HINTS && <p className="text-sm text-text-muted">{f.tx(DEMO_HINTS.code)}</p>}
          <Button asChild block>
            <Link href={`/reset-password?identifier=${encodeURIComponent(form.getValues('identifier'))}`}>{t('auth.enterCode')}</Link>
          </Button>
        </div>
      ) : (
        <form noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))} className="space-y-4">
          <Field
            id="f-id"
            label={t('form.identifier')}
            error={form.formState.errors.identifier?.message}
            required
          >
            <Input autoComplete="username" {...form.register('identifier')} />
          </Field>
          {m.isError && (
            <Alert tone="error">{m.error instanceof ApiError ? f.tx(m.error.text) : t('states.error')}</Alert>
          )}
          <Button type="submit" block size="lg" loading={m.isPending}>
            {t('auth.sendCode')}
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
