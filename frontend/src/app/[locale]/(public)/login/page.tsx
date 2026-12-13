'use client';
import { Suspense } from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { loginSchema, type LoginForm } from '@/contracts/forms';
import { authService } from '@/services/auth';
import { ApiError } from '@/services/http';
import { isReal } from '@/services/real/config';
import { useFormat } from '@/hooks/use-format';
import { DEMO_HINTS } from '@/lib/demo';
import { Link, useRouter } from '@/i18n/navigation';
import { AuthCard, PasswordInput, safeNext } from '@/components/auth/shared';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';

function Login() {
  const t = useTranslations();
  const f = useFormat();
  const sp = useSearchParams();
  const router = useRouter();
  const qc = useQueryClient();
  const form = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: '', password: '' },
  });
  const m = useMutation({
    mutationFn: (v: LoginForm) => authService.login(v.identifier, v.password),
    onSuccess: async (r) => {
      await qc.invalidateQueries();
      router.replace(safeNext(sp.get('next'), r.redirectTo));
    },
  });
  const e = form.formState.errors;
  return (
    <AuthCard
      title={t('auth.loginTitle')}
      subtitle={t('auth.loginSub')}
      footer={
        <>
          {t('auth.noAccount')}{' '}
          <Link href="/register" className="font-semibold text-primary">
            {t('auth.register')}
          </Link>
        </>
      }
    >
      {sp.get('reason') === 'expired' && (
        <Alert tone="warning" className="mb-4">
          {t('auth.expiredNote')}
        </Alert>
      )}
      <form noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))} className="space-y-4">
        <Field id="l-id" label={t('form.identifier')} error={e.identifier?.message} required>
          <Input
            autoComplete="username"
            inputMode="email"
            placeholder={t('form.identifierPh')}
            {...form.register('identifier')}
          />
        </Field>
        <Field id="l-pw" label={t('form.password')} error={e.password?.message} required>
          <PasswordInput autoComplete="current-password" {...form.register('password')} />
        </Field>
        {!isReal('auth') && (
          <div className="flex justify-end">
            <Link href="/forgot-password" className="text-sm font-semibold text-primary">
              {t('auth.forgot')}
            </Link>
          </div>
        )}
        {m.isError && (
          <Alert tone="error">{m.error instanceof ApiError ? f.tx(m.error.text) : t('states.error')}</Alert>
        )}
        <Button type="submit" block size="lg" loading={m.isPending}>
          {t('auth.login')}
        </Button>
      </form>
      {DEMO_HINTS && !isReal('auth') && (
        <p className="mt-4 text-sm text-text-muted">{f.tx(DEMO_HINTS.login)}</p>
      )}
    </AuthCard>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <Login />
    </Suspense>
  );
}
