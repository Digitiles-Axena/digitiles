'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { partnerService } from '@/services/partner';
import { ApiError } from '@/services/http';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';

export default function InventoryPage() {
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['partner-products', 'all'], queryFn: () => partnerService.products() });
  const [edits, setEdits] = React.useState<Record<string, string>>({});
  const adjust = useMutation({
    mutationFn: (v: { lotId: string; boxes: number }) => partnerService.adjustLot(v.lotId, v.boxes),
    onSuccess: (_, v) => {
      setEdits((e) => {
        const n = { ...e };
        delete n[v.lotId];
        return n;
      });
      void qc.invalidateQueries({ queryKey: ['partner-products'] });
    },
  });
  return (
    <div>
      <PageHeader title={t('ws.inventory')} subtitle={t('partner.inventorySub')} />
      {adjust.isError && (
        <Alert tone="error" className="mb-3">
          {adjust.error instanceof ApiError ? f.tx(adjust.error.text) : t('states.error')}
        </Alert>
      )}
      <Query
        q={q}
        isEmpty={(d) => d.items.length === 0}
        empty={<EmptyState title={t('partner.noProducts')} />}
      >
        {(d) => (
          <div className="overflow-x-auto rounded-card border border-border bg-card">
            <table className="w-full min-w-[720px] text-left text-base">
              <caption className="sr-only">{t('ws.inventory')}</caption>
              <thead className="bg-fill-warm/60 text-sm text-text-muted">
                <tr>
                  <th className="px-4 py-2">{t('partner.product')}</th>
                  <th className="px-4 py-2">{t('lot.no')}</th>
                  <th className="px-4 py-2">{t('lot.shade')}</th>
                  <th className="px-4 py-2">{t('partner.onHand')}</th>
                  <th className="px-4 py-2">{t('partner.reserved')}</th>
                  <th className="px-4 py-2">{t('partner.adjust')}</th>
                </tr>
              </thead>
              <tbody>
                {d.items.flatMap((p) =>
                  p.variants.flatMap((v) =>
                    v.lots.map((l) => (
                      <tr key={l.id} className="border-t border-border">
                        <td className="px-4 py-2">
                          <Link className="font-semibold text-primary" href={`/partner/products/${p.id}`}>
                            {f.tx(p.name)}
                          </Link>
                          <span className="block text-xs text-text-muted">{v.sku}</span>
                        </td>
                        <td className="px-4 py-2">{l.lotNo}</td>
                        <td className="px-4 py-2">{l.shadeCode}</td>
                        <td className="px-4 py-2">{f.num(l.boxes)}</td>
                        <td className="px-4 py-2">{f.num(l.reserved ?? 0)}</td>
                        <td className="px-4 py-2">
                          <form
                            className="flex gap-2"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const n = Number(edits[l.id]);
                              if (Number.isInteger(n) && n >= 0) adjust.mutate({ lotId: l.id, boxes: n });
                            }}
                          >
                            <Input
                              aria-label={t('partner.newCount', { lot: l.lotNo })}
                              className="w-24"
                              type="number"
                              min={l.reserved ?? 0}
                              value={edits[l.id] ?? ''}
                              placeholder={String(l.boxes)}
                              onChange={(e) => setEdits((x) => ({ ...x, [l.id]: e.target.value }))}
                            />
                            <Button size="sm" variant="secondary" type="submit" disabled={!edits[l.id]}>
                              {t('actions.save')}
                            </Button>
                          </form>
                        </td>
                      </tr>
                    )),
                  ),
                )}
              </tbody>
            </table>
          </div>
        )}
      </Query>
    </div>
  );
}
