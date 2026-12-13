'use client';
import * as React from 'react';
import { Suspense } from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { HardHat, Store, User } from 'lucide-react';
import { registrationSchema, otpSchema, type RegistrationForm } from '@/contracts/forms';
import { authService } from '@/services/auth';
import { ApiError } from '@/services/http';
import { useFormat } from '@/hooks/use-format';
import { DEMO_HINTS } from '@/lib/demo';
import { Link, useRouter } from '@/i18n/navigation';
import { AuthCard, PasswordInput } from '@/components/auth/shared';
import { Stepper } from '@/components/domain/blocks';
import { Field } from '@/components/ui/field';
import { Input, Select } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { DISTRICTS } from '@/lib/geo';
import { cn } from '@/lib/utils';

const ROLES = [
  ['customer', User],
  ['partner', Store],
  ['professional', HardHat],
] as const;
const SUBTYPES = {
  partner: ['showroom', 'dealer', 'supplier', 'manufacturer', 'transport'],
  professional: ['engineer', 'contractor', 'mistri', 'skilled_worker'],
} as const;

function Register() {
  const t = useTranslations();
  const f = useFormat();
  const sp = useSearchParams();
  const router = useRouter();
  const qc = useQueryClient();
  const initialRole =
    (['customer', 'partner', 'professional'] as const).find((r) => r === sp.get('role')) ?? 'customer';
  const [step, setStep] = React.useState(sp.get('role') ? 1 : 0);
  const [otp, setOtp] = React.useState('');
  const [otpError, setOtpError] = React.useState<string | null>(null);
  const form = useForm<RegistrationForm>({
    resolver: zodResolver(registrationSchema),
    defaultValues: {
      role: initialRole,
      subtype: '',
      name: '',
      identifier: '',
      password: '',
      confirmPassword: '',
      district: '',
      acceptTerms: false as unknown as true,
    },
  });
  const role = form.watch('role');
  const reg = useMutation({
    mutationFn: (v: RegistrationForm) =>
      authService.register({
        role: v.role,
        subtype: v.subtype || undefined,
        name: v.name,
        identifier: v.identifier,
        password: v.password,
        district: v.district,
      }),
    onSuccess: async (r) => {
      // Live backend: no code step, the account is signed in already.
      if (r.verified && r.redirectTo) {
        await qc.invalidateQueries();
        router.replace(r.redirectTo);
        return;
      }
      setStep(2);
    },
  });
  const verify = useMutation({
    mutationFn: (code: string) => authService.verifyOtp(reg.data!.userId, code),
    onSuccess: async (r) => {
      await qc.invalidateQueries();
      router.replace(r.redirectTo);
    },
  });
  const e = form.formState.errors;
  return (
    <AuthCard
      title={t('auth.registerTitle')}
      subtitle={t('auth.registerSub')}
      footer={
        <>
          {t('auth.haveAccount')}{' '}
          <Link href="/login" className="font-semibold text-primary">
            {t('auth.login')}
          </Link>
        </>
      }
    >
      <Stepper
        steps={[t('auth.steps.role'), t('auth.steps.details'), t('auth.steps.verify')]}
        current={step}
      />
      <div className="mt-6">
        {step === 0 && (
          <fieldset className="space-y-3">
            <legend className="mb-2 font-semibold">{t('auth.chooseRole')}</legend>
            {ROLES.map(([r, Icon]) => (
              <label
                key={r}
                className={cn(
                  'card flex cursor-pointer items-start gap-3 p-4',
                  role === r && 'border-primary bg-primary-tint/40',
                )}
              >
                <input
                  type="radio"
                  value={r}
                  className="mt-1 accent-[rgb(var(--primary))]"
                  {...form.register('role')}
                />
                <Icon className="mt-0.5 size-5 text-primary" aria-hidden />
                <span>
                  <span className="block font-semibold">{t(`auth.roles.${r}.title`)}</span>
                  <span className="text-sm text-text-muted">{t(`auth.roles.${r}.body`)}</span>
                </span>
              </label>
            ))}
            <Button block size="lg" onClick={() => setStep(1)}>
              {t('actions.continue')}
            </Button>
          </fieldset>
        )}
        {step === 1 && (
          <form noValidate onSubmit={form.handleSubmit((v) => reg.mutate(v))} className="space-y-4">
            {role !== 'customer' && (
              <>
                <Alert tone="info">{t('auth.reviewNote')}</Alert>
                <Field id="r-sub" label={t(`auth.subtype.${role}`)} error={e.subtype?.message} required>
                  <Select {...form.register('subtype')}>
                    <option value="">{t('form.choose')}</option>
                    {SUBTYPES[role].map((s) => (
                      <option key={s} value={s}>
                        {t(
                          role === 'partner'
                            ? `partnerType.${s}`
                            : (`profession.${s}` as 'profession.mistri'),
                        )}
                      </option>
                    ))}
                  </Select>
                </Field>
              </>
            )}
            <Field
              id="r-name"
              label={role === 'partner' ? t('form.businessName') : t('form.name')}
              error={e.name?.message}
              required
            >
              <Input autoComplete="name" {...form.register('name')} />
            </Field>
            <Field
              id="r-id"
              label={t('form.identifier')}
              hint={t('form.identifierHint')}
              error={e.identifier?.message}
              required
            >
              <Input
                autoComplete="username"
                placeholder={t('form.identifierPh')}
                {...form.register('identifier')}
              />
            </Field>
            <Field id="r-district" label={t('form.district')} error={e.district?.message} required>
              <Select {...form.register('district')}>
                <option value="">{t('form.choose')}</option>
                {DISTRICTS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d[f.locale]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              id="r-pw"
              label={t('form.password')}
              hint={t('form.passwordHint')}
              error={e.password?.message}
              required
            >
              <PasswordInput autoComplete="new-password" {...form.register('password')} />
            </Field>
            <Field id="r-pw2" label={t('form.confirmPassword')} error={e.confirmPassword?.message} required>
              <PasswordInput autoComplete="new-password" {...form.register('confirmPassword')} />
            </Field>
            <div>
              <label className="flex items-start gap-2 text-base">
                <Checkbox
                  checked={form.watch('acceptTerms') === true}
                  onCheckedChange={(c) =>
                    form.setValue('acceptTerms', (c === true) as true, { shouldValidate: true })
                  }
                  aria-describedby="terms-err"
                />
                <span>
                  {t.rich('auth.acceptTerms', {
                    terms: (c) => (
                      <Link href="/terms" className="font-semibold text-primary">
                        {c}
                      </Link>
                    ),
                    privacy: (c) => (
                      <Link href="/privacy" className="font-semibold text-primary">
                        {c}
                      </Link>
                    ),
                  })}
                </span>
              </label>
              {e.acceptTerms && (
                <p id="terms-err" role="alert" className="mt-1 text-sm text-danger">
                  {t(e.acceptTerms.message as 'validation.acceptTerms')}
                </p>
              )}
            </div>
            {reg.isError && (
              <Alert tone="error">
                {reg.error instanceof ApiError ? f.tx(reg.error.text) : t('states.error')}
              </Alert>
            )}
            <div className="flex gap-2">
              <Button type="button" variant="secondary" onClick={() => setStep(0)}>
                {t('actions.back')}
              </Button>
              <Button type="submit" className="flex-1" loading={reg.isPending}>
                {t('auth.createAccount')}
              </Button>
            </div>
          </form>
        )}
        {step === 2 && reg.data && (
          <form
            noValidate
            className="space-y-4"
            onSubmit={(ev) => {
              ev.preventDefault();
              const p = otpSchema.safeParse({ code: otp });
              if (!p.success) return setOtpError(p.error.issues[0].message);
              setOtpError(null);
              verify.mutate(otp);
            }}
          >
            <p className="text-base">{t('auth.otpSent', { target: reg.data.maskedTarget })}</p>
            <Field
              id="otp"
              label={t('auth.otp')}
              hint={DEMO_HINTS ? f.tx(DEMO_HINTS.code) : undefined}
              error={otpError ?? undefined}
              required
            >
              <Input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={otp}
                onChange={(ev) => setOtp(ev.target.value.replace(/\D/g, ''))}
                className="text-center text-lg tracking-[0.5em]"
              />
            </Field>
            {verify.isError && (
              <Alert tone="error">
                {verify.error instanceof ApiError ? f.tx(verify.error.text) : t('states.error')}
              </Alert>
            )}
            <Button type="submit" block size="lg" loading={verify.isPending}>
              {t('auth.verify')}
            </Button>
          </form>
        )}
      </div>
    </AuthCard>
  );
}

export default function RegisterPage() {
  return (
    <Suspense>
      <Register />
    </Suspense>
  );
}
