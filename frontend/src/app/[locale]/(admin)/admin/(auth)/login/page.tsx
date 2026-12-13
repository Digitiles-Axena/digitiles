'use client';
import { Suspense } from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { loginSchema, type LoginForm } from '@/contracts/forms';
import { authService } from '@/services/auth';
import { ApiError } from '@/services/http';
import { useFormat } from '@/hooks/use-format';
import { DEMO_HINTS } from '@/lib/demo';
import { isReal } from '@/services/real/config';
import { useRouter } from '@/i18n/navigation';
import { AuthCard, PasswordInput, safeNext } from '@/components/auth/shared';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';

function AdminLogin() {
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
    mutationFn: (v: LoginForm) => authService.login(v.identifier, v.password, true),
    onSuccess: async (r) => {
      await qc.invalidateQueries();
      const next = safeNext(sp.get('next'), '/admin');
      router.replace(
        r.redirectTo === '/admin/mfa'
          ? `/admin/mfa?next=${encodeURIComponent(next.startsWith('/admin') ? next : '/admin')}`
          : '/admin',
      );
    },
  });
  const e = form.formState.errors;
  return (
    <main id="main" className="min-h-screen bg-surface">
      <AuthCard
        title={
          <span className="flex items-center gap-2">
            <ShieldCheck className="size-6 text-primary" aria-hidden />
            {t('admin.loginTitle')}
          </span>
        }
        subtitle={t('admin.loginSub')}
      >
        <form noValidate onSubmit={form.handleSubmit((v) => m.mutate(v))} className="space-y-4">
          <Field id="al-id" label={t('form.email')} error={e.identifier?.message} required>
            <Input autoComplete="username" {...form.register('identifier')} />
          </Field>
          <Field id="al-pw" label={t('form.password')} error={e.password?.message} required>
            <PasswordInput autoComplete="current-password" {...form.register('password')} />
          </Field>
          {m.isError && (
            <Alert tone="error">{m.error instanceof ApiError ? f.tx(m.error.text) : t('states.error')}</Alert>
          )}
          <Button type="submit" block size="lg" loading={m.isPending}>
            {t('auth.login')}
          </Button>
        </form>
        <p className="mt-4 text-sm text-text-muted">
          {t('admin.loginNote')}
          {DEMO_HINTS && !isReal('auth') && <> {f.tx(DEMO_HINTS.adminLogin)}</>}
        </p>
      </AuthCard>
    </main>
  );
}
export default function Page() {
  return (
    <Suspense>
      <AdminLogin />
    </Suspense>
  );
}
