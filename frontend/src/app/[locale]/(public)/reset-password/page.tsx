'use client';
import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import type { z } from 'zod';
import { resetSchema } from '@/contracts/forms';
import { authService } from '@/services/auth';
import { ApiError } from '@/services/http';
import { useFormat } from '@/hooks/use-format';
import { DEMO_HINTS } from '@/lib/demo';
import { Link } from '@/i18n/navigation';
import { AuthCard, PasswordInput } from '@/components/auth/shared';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';

type F = z.infer<typeof resetSchema>;

export default function ResetPage() {
  const t = useTranslations();
  const f = useFormat();
  const form = useForm<F>({
    resolver: zodResolver(resetSchema),
    defaultValues: { identifier: '', code: '', password: '', confirmPassword: '' },
  });
  const m = useMutation({ mutationFn: (v: F) => authService.reset(v.code, v.password, v.identifier) });
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('identifier');
    if (id) form.setValue('identifier', id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const e = form.formState.errors;
  return (
    <AuthCard title={t('auth.resetTitle')} subtitle={t('auth.resetSub')}>
      {m.isSuccess ? (
        <div className="space-y-4">
          <Alert tone="success">{t('auth.resetDone')}</Alert>
          <Button asChild block>
            <Link href="/login">{t('auth.login')}</Link>
          </Button>
        </div>
      ) : (
        <form noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))} className="space-y-4">
          <Field id="rs-id" label={t('form.identifier')} error={e.identifier?.message}>
            <Input autoComplete="username" {...form.register('identifier')} />
          </Field>
          <Field
            id="rs-code"
            label={t('auth.otp')}
            hint={DEMO_HINTS ? f.tx(DEMO_HINTS.code) : undefined}
            error={e.code?.message}
            required
          >
            <Input
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              {...form.register('code')}
            />
          </Field>
          <Field id="rs-pw" label={t('form.newPassword')} error={e.password?.message} required>
            <PasswordInput autoComplete="new-password" {...form.register('password')} />
          </Field>
          <Field id="rs-pw2" label={t('form.confirmPassword')} error={e.confirmPassword?.message} required>
            <PasswordInput autoComplete="new-password" {...form.register('confirmPassword')} />
          </Field>
          {m.isError && (
            <Alert tone="error">{m.error instanceof ApiError ? f.tx(m.error.text) : t('states.error')}</Alert>
          )}
          <Button type="submit" block size="lg" loading={m.isPending}>
            {t('auth.resetSubmit')}
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
