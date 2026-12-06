'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { proService } from '@/services/professional';
import { ApiError } from '@/services/http';
import { useFormat } from '@/hooks/use-format';
import { PageHeader } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/checkbox';
import { Input, Label, Select } from '@/components/ui/input';
import { Alert } from '@/components/ui/feedback';
import { plain } from '@/lib/utils';

export default function ProServices() {
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['pro-me'], queryFn: proService.me });
  const refresh = () => qc.invalidateQueries({ queryKey: ['pro-me'] });
  const toggle = useMutation({
    mutationFn: (v: { id: string; active: boolean }) => proService.updateService(v.id, { active: v.active }),
    onSuccess: refresh,
  });
  const [n, setN] = React.useState({ titleBn: '', titleEn: '', price: '', unit: 'sqft', days: '1' });
  const add = useMutation({
    mutationFn: () =>
      proService.addService({
        title: { bn: plain(n.titleBn), en: plain(n.titleEn) },
        description: { bn: '', en: '' },
        priceFrom: Math.round(Number(n.price) * 100),
        unit: n.unit,
        durationDays: Number(n.days),
      }),
    onSuccess: () => {
      setN({ titleBn: '', titleEn: '', price: '', unit: 'sqft', days: '1' });
      void refresh();
    },
  });
  const valid = n.titleBn.trim().length > 1 && n.titleEn.trim().length > 1 && Number(n.price) > 0;
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title={t('ws.services')} subtitle={t('pro.servicesSub')} />
      {(toggle.error ?? add.error) && (
        <Alert tone="error">
          {(toggle.error ?? add.error) instanceof ApiError
            ? f.tx(((toggle.error ?? add.error) as ApiError).text)
            : t('states.error')}
        </Alert>
      )}
      <Query
        q={q}
        isEmpty={(d) => !d.professional?.services.length}
        empty={<EmptyState title={t('pro.noServices')} />}
      >
        {(d) => (
          <ul className="space-y-2">
            {d.professional!.services.map((s) => (
              <li key={s.id} className="card flex items-center gap-3 p-4">
                <div className="flex-1">
                  <p className="font-semibold">{f.tx(s.title)}</p>
                  <p className="text-sm text-text-muted">
                    {t('pro.priceUnit', { amount: f.money(s.priceFrom), unit: t(`units.${s.unit}`) })} •{' '}
                    {t('pro.durationDays', { n: f.num(s.durationDays) })}
                  </p>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  {t('pro.active')}
                  <Switch
                    checked={s.active}
                    onCheckedChange={(c) => toggle.mutate({ id: s.id, active: c })}
                  />
                </label>
              </li>
            ))}
          </ul>
        )}
      </Query>
      <form
        className="card grid gap-3 p-5 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) add.mutate();
        }}
      >
        <h2 className="text-lg sm:col-span-2">{t('pro.addService')}</h2>
        <div>
          <Label htmlFor="sv-bn">{t('pro.titleBn')}</Label>
          <Input
            id="sv-bn"
            lang="bn"
            value={n.titleBn}
            onChange={(e) => setN({ ...n, titleBn: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="sv-en">{t('pro.titleEn')}</Label>
          <Input
            id="sv-en"
            lang="en"
            value={n.titleEn}
            onChange={(e) => setN({ ...n, titleEn: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="sv-price">{t('pro.priceFrom')}</Label>
          <Input
            id="sv-price"
            type="number"
            min={0}
            value={n.price}
            onChange={(e) => setN({ ...n, price: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="sv-unit">{t('rfq.unit')}</Label>
          <Select id="sv-unit" value={n.unit} onChange={(e) => setN({ ...n, unit: e.target.value })}>
            {(['sqft', 'visit', 'day', 'project'] as const).map((u) => (
              <option key={u} value={u}>
                {t(`units.${u}`)}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="sv-days">{t('pro.duration')}</Label>
          <Input
            id="sv-days"
            type="number"
            min={1}
            value={n.days}
            onChange={(e) => setN({ ...n, days: e.target.value })}
          />
        </div>
        <Button type="submit" disabled={!valid} loading={add.isPending} className="self-end">
          {t('actions.add')}
        </Button>
      </form>
    </div>
  );
}
