'use client';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, Trash2 } from 'lucide-react';
import { addressSchema, type AddressForm } from '@/contracts/forms';
import { meService } from '@/services/auth';
import { useFormat } from '@/hooks/use-format';
import { PageHeader } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { Button } from '@/components/ui/button';
import { districtName } from '@/lib/geo';
import { AddressFields } from '@/components/customer/address-fields';

export default function AddressesPage() {
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['addresses'], queryFn: meService.addresses });
  const form = useForm<AddressForm>({
    resolver: zodResolver(addressSchema),
    defaultValues: { label: '', recipient: '', phone: '', district: '', area: '', line: '' },
  });
  const add = useMutation({
    mutationFn: meService.addAddress,
    onSuccess: () => {
      form.reset();
      void qc.invalidateQueries({ queryKey: ['addresses'] });
    },
  });
  const remove = useMutation({
    mutationFn: meService.removeAddress,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['addresses'] }),
  });
  return (
    <div className="space-y-6">
      <PageHeader title={t('address.title')} />
      <Query
        q={q}
        isEmpty={(d) => d.items.length === 0}
        empty={<EmptyState icon={MapPin} title={t('address.empty')} />}
      >
        {(d) => (
          <ul className="grid gap-3 sm:grid-cols-2">
            {d.items.map((a) => (
              <li key={a.id} className="card flex items-start justify-between gap-2 p-4 text-sm">
                <div>
                  <p className="font-semibold">{a.label}</p>
                  <p>
                    {a.recipient} • {a.phone}
                  </p>
                  <p className="text-text-muted">
                    {a.line}, {a.area}, {districtName(a.district, f.locale)}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t('actions.remove')}
                  onClick={() => a.id && remove.mutate(a.id)}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Query>
      <form
        noValidate
        onSubmit={form.handleSubmit((v) => add.mutate(v))}
        className="card grid gap-4 p-5 sm:grid-cols-2"
      >
        <h2 className="text-lg sm:col-span-2">{t('address.add')}</h2>
        <AddressFields form={form} />
        <Button type="submit" loading={add.isPending} className="sm:w-fit">
          {t('actions.save')}
        </Button>
      </form>
    </div>
  );
}
