'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import type { VisualizerAsset } from '@/contracts';
import { visualizerService } from '@/services/visualizer';
import { Query } from '@/components/domain/states';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/feedback';
import { AssetCard } from './asset-card';
import { AssetEditor, type AssetEditorProduct } from './asset-editor';

/** Partner: textures for one of their products, with status and review notes; add or fix and resubmit. */
export function PartnerVisualizerPanel({ product }: { product: AssetEditorProduct }) {
  const t = useTranslations();
  const toast = useToast();
  const qc = useQueryClient();
  const queryKey = ['viz-assets', 'partner', product.id];
  const q = useQuery({ queryKey, queryFn: () => visualizerService.partnerAssets(product.id) });
  const [editing, setEditing] = React.useState<VisualizerAsset | 'new' | null>(null);

  const done = () => {
    setEditing(null);
    void qc.invalidateQueries({ queryKey: ['viz-assets'] });
    toast({ tone: 'success', title: t('vizAssets.submitted') });
  };

  return (
    <section className="card space-y-4 p-5" aria-labelledby="viz-panel-title">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="viz-panel-title" className="text-lg">
            {t('vizAssets.partnerTitle')}
          </h2>
          <p className="text-sm text-text-muted">{t('vizAssets.partnerHint')}</p>
        </div>
        {editing === null && (
          <Button variant="secondary" onClick={() => setEditing('new')}>
            <Plus />
            {t('vizAssets.addTexture')}
          </Button>
        )}
      </div>
      {editing !== null ? (
        <AssetEditor
          key={editing === 'new' ? 'new' : editing.id}
          mode="partner"
          product={product}
          existing={editing === 'new' ? undefined : editing}
          onDone={done}
          onCancel={() => setEditing(null)}
        />
      ) : (
        <Query
          q={q}
          isEmpty={(d) => d.length === 0}
          empty={<p className="text-base">{t('vizAssets.partnerEmpty')}</p>}
        >
          {(items) => (
            <div className="space-y-3">
              {items.map((a) => (
                <AssetCard key={a.id} asset={a} showProduct={false}>
                  {(a.status === 'rejected' || a.status === 'pending') && (
                    <Button size="sm" variant="secondary" onClick={() => setEditing(a)}>
                      <Pencil />
                      {a.status === 'rejected' ? t('vizAssets.fixResubmit') : t('vizAssets.edit')}
                    </Button>
                  )}
                </AssetCard>
              ))}
            </div>
          )}
        </Query>
      )}
    </section>
  );
}
