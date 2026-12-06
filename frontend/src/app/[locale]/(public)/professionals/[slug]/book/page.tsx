'use client';
import * as React from 'react';
import { use } from 'react';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { bookingSchema, type BookingForm } from '@/contracts/forms';
import { directoryService } from '@/services/catalog';
import { bookingService } from '@/services/commerce';
import { useSession } from '@/hooks/use-session';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader } from '@/components/domain/blocks';
import { ErrorState, ListSkeleton, SignInRequired, EmptyState } from '@/components/domain/states';
import { Field } from '@/components/ui/field';
import { Input, Select, Textarea } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { DISTRICTS } from '@/lib/geo';
import { ApiError } from '@/services/http';

export default function BookPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const t = useTranslations();
  const f = useFormat();
  const s = useSession();
  const pro = useQuery({
    queryKey: ['professional', slug],
    queryFn: () => directoryService.professional(slug),
  });
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const form = useForm<BookingForm>({
    resolver: zodResolver(bookingSchema),
    defaultValues: { serviceId: '', date: tomorrow, slot: 'morning', district: '', area: '', notes: '' },
  });
  React.useEffect(() => {
    const first = pro.data?.professional.services[0];
    if (first && !form.getValues('serviceId')) form.setValue('serviceId', first.id);
  }, [pro.data, form]);
  const m = useMutation({
    mutationFn: (v: BookingForm) =>
      bookingService.create({ ...v, professionalId: pro.data!.professional.id }),
  });
  const e = form.formState.errors;
  if (s.isLoading || pro.isLoading)
    return (
      <div className="container py-8">
        <ListSkeleton />
      </div>
    );
  if (pro.isError)
    return (
      <div className="container py-8">
        <ErrorState error={pro.error} onRetry={() => pro.refetch()} />
      </div>
    );
  if (!s.signedIn)
    return (
      <div className="container py-8">
        <SignInRequired next={`/professionals/${slug}/book`} />
      </div>
    );
  if (!s.has('customer'))
    return (
      <div className="container py-8">
        <EmptyState title={t('product.customerOnly')} />
      </div>
    );
  const p = pro.data!.professional;
  if (m.isSuccess)
    return (
      <div className="container max-w-xl py-10 text-center">
        <CheckCircle2 className="mx-auto size-12 text-success-fg" aria-hidden />
        <h1 className="mt-3 text-xl">{t('booking.sent')}</h1>
        <p className="mt-1 text-text-muted">{t('booking.sentBody', { code: m.data.code, name: p.name })}</p>
        <Button asChild className="mt-5">
          <Link href="/account/bookings">{t('booking.viewMine')}</Link>
        </Button>
      </div>
    );
  return (
    <div className="container max-w-2xl pb-20 pt-6">
      <PageHeader
        title={t('booking.title', { name: p.name })}
        subtitle={t('booking.subtitle')}
        crumbs={[
          { label: t('pro.directoryTitle'), href: '/professionals' },
          { label: p.name, href: `/professionals/${slug}` },
          { label: t('pro.book') },
        ]}
      />
      <form
        noValidate
        onSubmit={form.handleSubmit((v) => m.mutate(v))}
        className="card grid gap-4 p-5 md:grid-cols-2"
      >
        <Field
          id="b-service"
          label={t('booking.service')}
          error={e.serviceId?.message}
          required
          className="md:col-span-2"
        >
          <Select {...form.register('serviceId')}>
            {p.services
              .filter((x) => x.active)
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {f.tx(x.title)} — {f.money(x.priceFrom)}/{t(`units.${x.unit}`)}
                </option>
              ))}
          </Select>
        </Field>
        <Field id="b-date" label={t('booking.date')} error={e.date?.message} required>
          <Input type="date" min={tomorrow} {...form.register('date')} />
        </Field>
        <Field id="b-slot" label={t('booking.slot')} required>
          <Select {...form.register('slot')}>
            {(['morning', 'afternoon', 'evening'] as const).map((x) => (
              <option key={x} value={x}>
                {t(`slot.${x}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="b-district" label={t('form.district')} error={e.district?.message} required>
          <Select {...form.register('district')}>
            <option value="">{t('form.choose')}</option>
            {DISTRICTS.filter((d) => p.serviceAreas.includes(d.id)).map((d) => (
              <option key={d.id} value={d.id}>
                {d[f.locale]}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="b-area" label={t('form.area')} error={e.area?.message} required>
          <Input {...form.register('area')} />
        </Field>
        <Field id="b-notes" label={t('booking.notes')} error={e.notes?.message} className="md:col-span-2">
          <Textarea rows={4} {...form.register('notes')} />
        </Field>
        {m.isError && (
          <Alert tone="error" className="md:col-span-2">
            {m.error instanceof ApiError ? f.tx(m.error.text) : t('states.error')}
          </Alert>
        )}
        <Button type="submit" size="lg" loading={m.isPending} className="md:col-span-2">
          {t('booking.submit')}
        </Button>
      </form>
    </div>
  );
}
