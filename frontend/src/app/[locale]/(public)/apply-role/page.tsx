'use client';
import * as React from 'react';
import { Suspense } from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { meService } from '@/services/auth';
import { ApiError } from '@/services/http';
import { businessProfileSchema, professionalProfileSchema, logisticsProfileSchema } from '@/contracts/forms';
import { useSession } from '@/hooks/use-session';
import { useFormat } from '@/hooks/use-format';
import { PageHeader } from '@/components/domain/blocks';
import { ListSkeleton, SignInRequired } from '@/components/domain/states';
import { StatusChip } from '@/components/domain/status';
import { UploadControl, type Uploaded } from '@/components/domain/upload';
import { Field } from '@/components/ui/field';
import { Input, Select, Textarea } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { DISTRICTS } from '@/lib/geo';

const SUB = {
  partner: ['showroom', 'dealer', 'supplier', 'manufacturer', 'transport'],
  professional: ['engineer', 'contractor', 'mistri', 'skilled_worker'],
} as const;
const FIELDS = {
  business: [
    'legalName',
    'tradeLicence',
    'tinBin',
    'district',
    'area',
    'address',
    'contactPhone',
    'payoutAccount',
  ],
  logistics: ['vehicleTypes', 'capacityTons', 'coverageDistricts', 'driverCount', 'licenceNo', 'insuranceNo'],
  professional: ['years', 'skills', 'serviceAreas', 'rateFrom', 'bio'],
} as const;

function Apply() {
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const sp = useSearchParams();
  const s = useSession();
  const apps = useQuery({
    queryKey: ['my-applications'],
    queryFn: meService.applications,
    enabled: s.signedIn,
  });
  const [role, setRole] = React.useState<'partner' | 'professional'>(
    sp.get('role') === 'professional' ? 'professional' : 'partner',
  );
  const [subtype, setSubtype] = React.useState('');
  const [values, setValues] = React.useState<Record<string, string>>({});
  const [docs, setDocs] = React.useState<Uploaded[]>([]);
  const [terms, setTerms] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const m = useMutation({ mutationFn: meService.applyRole, onSuccess: () => qc.invalidateQueries() });
  if (s.isLoading) return <ListSkeleton />;
  if (!s.signedIn) return <SignInRequired next="/apply-role" />;
  const group = role === 'professional' ? 'professional' : subtype === 'transport' ? 'logistics' : 'business';
  const fields = FIELDS[group];
  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const schema =
      group === 'professional'
        ? professionalProfileSchema
        : group === 'logistics'
          ? logisticsProfileSchema
          : businessProfileSchema;
    const res = schema.safeParse(group === 'professional' ? { ...values, profession: subtype } : values);
    const errs: Record<string, string> = {};
    if (!subtype) errs.subtype = 'validation.required';
    if (!res.success) for (const i of res.error.issues) errs[String(i.path[0])] ??= i.message;
    if (docs.length === 0) errs.docs = 'validation.documentsRequired';
    if (!terms) errs.terms = 'validation.acceptTerms';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    m.mutate({ role, subtype, profile: values, documentIds: docs.map((d) => d.id) });
  };
  const existing = apps.data?.items ?? [];
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      {m.isSuccess ? (
        <Alert tone="success" title={t('apply.sent')}>
          {t('apply.sentBody')}
        </Alert>
      ) : (
        <form noValidate onSubmit={submit} className="card grid gap-4 p-5 sm:grid-cols-2">
          <Field id="a-role" label={t('apply.role')}>
            <Select
              value={role}
              onChange={(e) => {
                setRole(e.target.value as typeof role);
                setSubtype('');
              }}
            >
              <option value="partner">{t('auth.roles.partner.title')}</option>
              <option value="professional">{t('auth.roles.professional.title')}</option>
            </Select>
          </Field>
          <Field id="a-sub" label={t(`auth.subtype.${role}`)} error={errors.subtype} required>
            <Select value={subtype} onChange={(e) => setSubtype(e.target.value)}>
              <option value="">{t('form.choose')}</option>
              {SUB[role].map((x) => (
                <option key={x} value={x}>
                  {t(role === 'partner' ? `partnerType.${x}` : (`profession.${x}` as 'profession.mistri'))}
                </option>
              ))}
            </Select>
          </Field>
          {fields.map((k) => (
            <Field
              key={k}
              id={`a-${k}`}
              label={t(`apply.fields.${k}`)}
              error={errors[k]}
              required={k !== 'bio'}
              className={k === 'address' || k === 'bio' ? 'sm:col-span-2' : undefined}
            >
              {k === 'bio' ? (
                <Textarea
                  rows={3}
                  value={values[k] ?? ''}
                  onChange={(e) => setValues((v) => ({ ...v, [k]: e.target.value }))}
                />
              ) : k === 'district' ? (
                <Select
                  value={values[k] ?? ''}
                  onChange={(e) => setValues((v) => ({ ...v, [k]: e.target.value }))}
                >
                  <option value="">{t('form.choose')}</option>
                  {DISTRICTS.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d[f.locale]}
                    </option>
                  ))}
                </Select>
              ) : (
                <Input
                  value={values[k] ?? ''}
                  inputMode={
                    ['years', 'capacityTons', 'driverCount', 'rateFrom', 'tinBin'].includes(k)
                      ? 'numeric'
                      : undefined
                  }
                  onChange={(e) => setValues((v) => ({ ...v, [k]: e.target.value }))}
                />
              )}
            </Field>
          ))}
          <div className="sm:col-span-2">
            <p className="mb-1 text-sm font-semibold">{t('apply.documents')}</p>
            <p className="mb-2 text-sm text-text-muted">{t(`apply.docHint.${group}`)}</p>
            <UploadControl onChange={setDocs} />
            {errors.docs && (
              <p role="alert" className="mt-1 text-sm text-danger">
                {t(errors.docs as 'validation.required')}
              </p>
            )}
          </div>
          <label className="flex items-start gap-2 text-base sm:col-span-2">
            <Checkbox checked={terms} onCheckedChange={(c) => setTerms(c === true)} />
            <span>{t('apply.terms')}</span>
          </label>
          {errors.terms && (
            <p role="alert" className="text-sm text-danger sm:col-span-2">
              {t(errors.terms as 'validation.required')}
            </p>
          )}
          {m.isError && (
            <Alert tone="error" className="sm:col-span-2">
              {m.error instanceof ApiError ? f.tx(m.error.text) : t('states.error')}
            </Alert>
          )}
          <Button type="submit" size="lg" loading={m.isPending} className="sm:col-span-2">
            {t('apply.submit')}
          </Button>
        </form>
      )}
      <aside className="card h-fit p-4">
        <p className="mb-2 font-semibold">{t('apply.mine')}</p>
        {existing.length === 0 ? (
          <p className="text-sm text-text-muted">{t('apply.none')}</p>
        ) : (
          <ul className="space-y-2">
            {existing.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-2 text-sm">
                <span>
                  {t(`auth.roles.${a.role}.title` as 'auth.roles.partner.title')} • {a.subtype}
                </span>
                <StatusChip status={a.status} />
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}

export default function ApplyRolePage() {
  const t = useTranslations();
  return (
    <div className="container pb-20 pt-6">
      <PageHeader
        title={t('apply.title')}
        subtitle={t('apply.subtitle')}
        crumbs={[{ label: t('nav.home'), href: '/' }, { label: t('apply.title') }]}
      />
      <Suspense fallback={<ListSkeleton />}>
        <Apply />
      </Suspense>
    </div>
  );
}
