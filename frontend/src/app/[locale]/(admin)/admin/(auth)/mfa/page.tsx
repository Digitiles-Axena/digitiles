'use client';
import * as React from 'react';
import { Suspense } from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { otpSchema } from '@/contracts/forms';
import { authService } from '@/services/auth';
import { ApiError } from '@/services/http';
import { useFormat } from '@/hooks/use-format';
import { DEMO_HINTS } from '@/lib/demo';
import { useRouter } from '@/i18n/navigation';
import { AuthCard, safeNext } from '@/components/auth/shared';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';

function Mfa() {
  const t = useTranslations();
  const f = useFormat();
  const sp = useSearchParams();
  const router = useRouter();
  const qc = useQueryClient();
  const [code, setCode] = React.useState('');
  const [err, setErr] = React.useState<string>();
  const m = useMutation({
    mutationFn: authService.mfa,
    onSuccess: async () => {
      await qc.invalidateQueries();
      const n = safeNext(sp.get('next'), '/admin');
      router.replace(n.startsWith('/admin') ? n : '/admin');
    },
  });
  return (
    <main id="main" className="min-h-screen bg-surface">
      <AuthCard
        title={
          <span className="flex items-center gap-2">
            <KeyRound className="size-6 text-primary" aria-hidden />
            {t('admin.mfaTitle')}
          </span>
        }
        subtitle={t('admin.mfaSub')}
      >
        <form
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const p = otpSchema.safeParse({ code });
            if (!p.success) return setErr(p.error.issues[0].message);
            setErr(undefined);
            m.mutate(code);
          }}
        >
          <Field
            id="mfa"
            label={t('admin.mfaCode')}
            hint={DEMO_HINTS ? f.tx(DEMO_HINTS.code) : undefined}
            error={err}
            required
          >
            <Input
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              className="text-center text-lg tracking-[0.5em]"
            />
          </Field>
          {m.isError && (
            <Alert tone="error">{m.error instanceof ApiError ? f.tx(m.error.text) : t('states.error')}</Alert>
          )}
          <Button type="submit" block size="lg" loading={m.isPending}>
            {t('auth.verify')}
          </Button>
        </form>
      </AuthCard>
    </main>
  );
}
export default function Page() {
  return (
    <Suspense>
      <Mfa />
    </Suspense>
  );
}
