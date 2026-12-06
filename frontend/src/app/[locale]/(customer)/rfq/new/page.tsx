'use client';
import * as React from 'react';
import { Suspense } from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { rfqSchema, type RfqForm } from '@/contracts/forms';
import { rfqService } from '@/services/commerce';
import { catalogService } from '@/services/catalog';
import { ApiError } from '@/services/http';
import { useCategories } from '@/hooks/use-api';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader, Stepper, KeyValue } from '@/components/domain/blocks';
import { UploadControl, type Uploaded } from '@/components/domain/upload';
import { Field } from '@/components/ui/field';
import { Input, Select, Textarea } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { DISTRICTS, districtName } from '@/lib/geo';
import { plain } from '@/lib/utils';

function NewRfq() {
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const sp = useSearchParams();
  const cats = useCategories();
  const productId = sp.get('product') ?? undefined;
  const all = useQuery({
    queryKey: ['products', { pageSize: 50 }],
    queryFn: () => catalogService.products({ pageSize: 50 }),
    enabled: !!productId,
  });
  const product = all.data?.items.find((p) => p.id === productId);
  const [step, setStep] = React.useState(0);
  const [files, setFiles] = React.useState<Uploaded[]>([]);
  const week = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
  const unit = (['sqft', 'box', 'bag', 'piece'] as const).find((u) => u === sp.get('unit')) ?? 'sqft';
  const form = useForm<RfqForm>({
    resolver: zodResolver(rfqSchema),
    defaultValues: {
      productId,
      categoryId: '',
      title: '',
      quantity: Number(sp.get('qty')) || ('' as unknown as number),
      unit,
      district: '',
      area: '',
      neededBy: week,
      notes: '',
      attachmentIds: [],
    },
  });
  React.useEffect(() => {
    if (product) {
      form.setValue('categoryId', product.categoryId);
      if (!form.getValues('title')) form.setValue('title', f.tx(product.name));
    }
  }, [product, form, f]);
  const m = useMutation({
    mutationFn: (v: RfqForm) =>
      rfqService.create({ ...v, notes: plain(v.notes ?? ''), attachmentIds: files.map((x) => x.id) }),
    onSuccess: () => {
      setStep(2);
      void qc.invalidateQueries({ queryKey: ['my-rfqs'] });
    },
  });
  const e = form.formState.errors;
  const v = form.getValues();
  return (
    <div className="container max-w-3xl pb-20 pt-6">
      <PageHeader
        title={t('rfq.newTitle')}
        subtitle={t('rfq.newSub')}
        crumbs={[{ label: t('nav.home'), href: '/' }, { label: t('rfq.newTitle') }]}
      />
      <Stepper steps={[t('rfq.steps.details'), t('rfq.steps.review'), t('rfq.steps.sent')]} current={step} />
      <div className="mt-6">
        {step === 0 && (
          <form
            noValidate
            className="card grid gap-4 p-5 sm:grid-cols-2"
            onSubmit={form.handleSubmit(() => setStep(1))}
          >
            {product && (
              <Alert tone="info" className="sm:col-span-2">
                {t('rfq.forProduct', { name: f.tx(product.name), seller: product.sellerName })}
              </Alert>
            )}
            <Field
              id="q-title"
              label={t('rfq.titleLabel')}
              error={e.title?.message}
              required
              className="sm:col-span-2"
            >
              <Input placeholder={t('rfq.titlePh')} {...form.register('title')} />
            </Field>
            <Field id="q-cat" label={t('market.category')} error={e.categoryId?.message} required>
              <Select {...form.register('categoryId')}>
                <option value="">{t('form.choose')}</option>
                {cats.data?.items.map((c) => (
                  <option key={c.id} value={c.id}>
                    {f.tx(c.name)}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid grid-cols-[1fr_110px] gap-2">
              <Field id="q-qty" label={t('rfq.quantity')} error={e.quantity?.message} required>
                <Input type="number" inputMode="decimal" min={1} {...form.register('quantity')} />
              </Field>
              <Field id="q-unit" label={t('rfq.unit')}>
                <Select {...form.register('unit')}>
                  {(['sqft', 'box', 'bag', 'piece'] as const).map((u) => (
                    <option key={u} value={u}>
                      {t(`units.${u}`)}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field id="q-district" label={t('form.district')} error={e.district?.message} required>
              <Select {...form.register('district')}>
                <option value="">{t('form.choose')}</option>
                {DISTRICTS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d[f.locale]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field id="q-area" label={t('form.area')} error={e.area?.message} required>
              <Input {...form.register('area')} />
            </Field>
            <Field id="q-date" label={t('rfq.neededBy')} error={e.neededBy?.message} required>
              <Input type="date" min={new Date().toISOString().slice(0, 10)} {...form.register('neededBy')} />
            </Field>
            <Field
              id="q-notes"
              label={t('rfq.notes')}
              hint={t('rfq.notesHint')}
              error={e.notes?.message}
              className="sm:col-span-2"
            >
              <Textarea rows={4} {...form.register('notes')} />
            </Field>
            <div className="sm:col-span-2">
              <p className="mb-1 text-sm font-semibold">{t('rfq.attachments')}</p>
              <UploadControl onChange={setFiles} max={5} />
            </div>
            <Button type="submit" size="lg" className="sm:col-span-2">
              {t('rfq.review')}
            </Button>
          </form>
        )}
        {step === 1 && (
          <div className="card space-y-4 p-5">
            <KeyValue
              rows={[
                [t('rfq.titleLabel'), v.title],
                [t('market.category'), f.tx(cats.data?.items.find((c) => c.id === v.categoryId)?.name)],
                [t('rfq.quantity'), `${f.num(Number(v.quantity))} ${t(`units.${v.unit}`)}`],
                [t('rfq.location'), `${v.area}, ${districtName(v.district, f.locale)}`],
                [t('rfq.neededBy'), f.date(v.neededBy)],
                [t('rfq.notes'), v.notes || '—'],
                [t('rfq.attachments'), f.num(files.length)],
              ]}
            />
            <Alert tone="info">{t('rfq.routingNote')}</Alert>
            {m.isError && (
              <Alert tone="error">
                {m.error instanceof ApiError ? f.tx(m.error.text) : t('states.error')}
              </Alert>
            )}
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setStep(0)}>
                {t('actions.edit')}
              </Button>
              <Button
                className="flex-1"
                size="lg"
                loading={m.isPending}
                onClick={() => m.mutate(form.getValues())}
                data-testid="rfq-submit"
              >
                {t('rfq.submit')}
              </Button>
            </div>
          </div>
        )}
        {step === 2 && m.data && (
          <div className="card p-8 text-center" data-testid="rfq-submitted">
            <CheckCircle2 className="mx-auto size-12 text-success-fg" aria-hidden />
            <h2 className="mt-3 text-xl">{t('rfq.sentTitle', { code: m.data.code })}</h2>
            <p className="mt-1 text-text-muted">
              {t('rfq.sentBody', { n: f.num(m.data.routedPartnerIds.length) })}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Button asChild>
                <Link href={`/account/rfqs/${m.data.id}/quotations`}>{t('rfq.track')}</Link>
              </Button>
              <Button asChild variant="secondary">
                <Link href="/marketplace">{t('nav.marketplace')}</Link>
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function NewRfqPage() {
  return (
    <Suspense>
      <NewRfq />
    </Suspense>
  );
}
