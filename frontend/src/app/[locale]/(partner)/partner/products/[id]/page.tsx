'use client';
import * as React from 'react';
import { use } from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Send, EyeOff } from 'lucide-react';
import { lotSchema, type ProductForm } from '@/contracts/forms';
import { partnerService } from '@/services/partner';
import { ApiError } from '@/services/http';
import { productMachine } from '@/domain/machines';
import { useFormat } from '@/hooks/use-format';
import { PageHeader } from '@/components/domain/blocks';
import { Query } from '@/components/domain/states';
import { StatusChip } from '@/components/domain/status';
import { ProductEditor } from '@/components/partner/product-form';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Alert, useToast } from '@/components/ui/feedback';
import { PartnerVisualizerPanel } from '@/components/visualizer/assets/partner-panel';
import { isReal } from '@/services/real/config';
import { plain } from '@/lib/utils';

export default function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const t = useTranslations();
  const f = useFormat();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['partner-product', id], queryFn: () => partnerService.product(id) });
  const refresh = () => qc.invalidateQueries({ queryKey: ['partner-product', id] });
  const save = useMutation({
    mutationFn: (v: ProductForm) =>
      partnerService.updateProduct(id, {
        ...v,
        pricePerBox: Math.round(v.pricePerBox * 100),
        descriptionBn: plain(v.descriptionBn ?? ''),
        descriptionEn: plain(v.descriptionEn ?? ''),
      }),
    onSuccess: () => {
      void refresh();
      toast({ tone: 'success', title: t('toast.saved') });
    },
  });
  const submit = useMutation({
    mutationFn: () => partnerService.submitProduct(id),
    onSuccess: () => {
      void refresh();
      toast({ tone: 'success', title: t('partner.submitted') });
    },
  });
  const unpublish = useMutation({
    mutationFn: () => partnerService.unpublishProduct(id),
    onSuccess: refresh,
  });
  const [lot, setLot] = React.useState({ lotNo: '', shadeCode: '', caliber: '', boxes: '' });
  const [lotErr, setLotErr] = React.useState<string | null>(null);
  const addLot = useMutation({
    mutationFn: () => partnerService.addLot(id, { ...lot, boxes: Number(lot.boxes) }),
    onSuccess: () => {
      setLot({ lotNo: '', shadeCode: '', caliber: '', boxes: '' });
      void refresh();
    },
  });
  const err = save.error ?? submit.error ?? unpublish.error ?? addLot.error;
  return (
    <Query q={q}>
      {(p) => {
        const v = p.variants[0];
        const s = p.specs;
        const initial: Partial<ProductForm> = {
          nameBn: p.name.bn,
          nameEn: p.name.en,
          categoryId: p.categoryId,
          brandId: p.brandId,
          size: v.size,
          finish: v.finish,
          usage: s.usage.en,
          origin: s.origin,
          waterAbsorption: s.waterAbsorption ?? '',
          pei: s.pei ?? '',
          slipResistance: s.slipResistance ?? '',
          thicknessMm: s.thicknessMm,
          piecesPerBox: v.piecesPerBox,
          coveragePerBoxSqft: v.coveragePerBoxSqft,
          weightPerBoxKg: v.weightPerBoxKg,
          pricePerBox: v.pricePerBox / 100,
          descriptionBn: p.description.bn,
          descriptionEn: p.description.en,
        };
        return (
          <div className="space-y-6">
            <PageHeader
              title={f.tx(p.name)}
              crumbs={[{ label: t('ws.products'), href: '/partner/products' }, { label: f.tx(p.name) }]}
              actions={
                <>
                  <StatusChip status={p.status} />
                  {productMachine.can(p.status, 'submitted', 'partner') && (
                    <Button
                      onClick={() => submit.mutate()}
                      loading={submit.isPending}
                      disabled={p.missing.length > 0}
                    >
                      <Send />
                      {t('partner.submitReview')}
                    </Button>
                  )}
                  {productMachine.can(p.status, 'unpublished', 'partner') && (
                    <Button
                      variant="secondary"
                      onClick={() => unpublish.mutate()}
                      loading={unpublish.isPending}
                    >
                      <EyeOff />
                      {t('partner.unpublish')}
                    </Button>
                  )}
                </>
              }
            />
            {p.missing.length > 0 && (
              <Alert tone="warning" title={t('partner.missingTitle')}>
                {p.missing.map((m) => t(`partner.form.${m}` as 'partner.form.pei')).join(', ')}
              </Alert>
            )}
            {p.status === 'published' && <Alert tone="info">{t('partner.editPublished')}</Alert>}
            {err && (
              <Alert tone="error">{err instanceof ApiError ? f.tx(err.text) : t('states.error')}</Alert>
            )}
            <ProductEditor
              key={p.id + p.status}
              initial={initial}
              onSubmit={(x) => save.mutate(x)}
              pending={save.isPending}
              submitLabel={t('actions.save')}
            />
            <section className="card p-5">
              <h2 className="text-lg">{t('partner.lots')}</h2>
              <p className="mb-3 text-sm text-text-muted">{t('partner.lotsHint')}</p>
              <ul className="mb-4 space-y-1 text-base">
                {v.lots.map((l) => (
                  <li
                    key={l.id}
                    className="flex flex-wrap justify-between gap-2 rounded-ctl border border-border p-2"
                  >
                    <span className="font-semibold">{l.lotNo}</span>
                    <span>
                      {t('lot.shade')}: {l.shadeCode} • {t('lot.caliber')}: {l.caliber}
                    </span>
                    <span>
                      {t('partner.lotStock', { boxes: f.num(l.boxes), reserved: f.num(l.reserved ?? 0) })}
                    </span>
                  </li>
                ))}
              </ul>
              <form
                className="grid gap-2 sm:grid-cols-5 sm:items-end"
                onSubmit={(e) => {
                  e.preventDefault();
                  const r = lotSchema.safeParse(lot);
                  if (!r.success) return setLotErr(r.error.issues[0].message);
                  setLotErr(null);
                  addLot.mutate();
                }}
              >
                {(['lotNo', 'shadeCode', 'caliber', 'boxes'] as const).map((k) => (
                  <div key={k}>
                    <Label htmlFor={`lot-${k}`}>{t(`partner.lotForm.${k}`)}</Label>
                    <Input
                      id={`lot-${k}`}
                      inputMode={k === 'boxes' ? 'numeric' : undefined}
                      value={lot[k]}
                      onChange={(e) => setLot((x) => ({ ...x, [k]: e.target.value }))}
                    />
                  </div>
                ))}
                <Button type="submit" loading={addLot.isPending}>
                  {t('partner.addLot')}
                </Button>
              </form>
              {lotErr && (
                <p role="alert" className="mt-2 text-sm text-danger">
                  {t(lotErr as 'validation.required')}
                </p>
              )}
            </section>
            {/* Mock products: texture panel only when the visualizer area is on the mock API too. */}
            {!isReal('visualizer') && (
              <PartnerVisualizerPanel
                product={{ id: p.id, name: f.tx(p.name), size: v.size, finish: v.finish }}
              />
            )}
          </div>
        );
      }}
    </Query>
  );
}
