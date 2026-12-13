'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Search, Trash2, X } from 'lucide-react';
import type { AssetStatus, ProductCard, VisualizerAsset } from '@/contracts';
import { visualizerService } from '@/services/visualizer';
import { isReal } from '@/services/real/config';
import { ApiError } from '@/services/http';
import { useProducts } from '@/hooks/use-api';
import { useFormat } from '@/hooks/use-format';
import { PageHeader } from '@/components/domain/blocks';
import { Query } from '@/components/domain/states';
import { ConfirmDelete } from '@/components/domain/confirm-delete';
import { AssetCard } from '@/components/visualizer/assets/asset-card';
import { AssetEditor } from '@/components/visualizer/assets/asset-editor';
import { Button } from '@/components/ui/button';
import { Input, Label, Select, Textarea } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Alert, useToast } from '@/components/ui/feedback';

const errText = (e: unknown, f: ReturnType<typeof useFormat>, fallback: string) =>
  e instanceof ApiError ? f.tx(e.text) : fallback;

export default function VisualizerAssetsAdmin() {
  const t = useTranslations();
  const [tab, setTab] = React.useState('queue');
  // Product ids come from the catalogue area; textures from the visualizer area. Both must use the same backend.
  const mismatch = isReal('catalog') !== isReal('visualizer');
  return (
    <div className="space-y-6">
      <PageHeader title={t('vizAssets.adminTitle')} subtitle={t('vizAssets.adminSubtitle')} />
      {mismatch && <Alert tone="warning">{t('vizAssets.areaMismatch')}</Alert>}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger hasPanel value="queue">
            {t('vizAssets.tabs.queue')}
          </TabsTrigger>
          <TabsTrigger hasPanel value="all">
            {t('vizAssets.tabs.all')}
          </TabsTrigger>
          <TabsTrigger hasPanel value="new">
            {t('vizAssets.tabs.new')}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="queue" className="mt-4">
          <ReviewQueue />
        </TabsContent>
        <TabsContent value="all" className="mt-4">
          <AllAssets />
        </TabsContent>
        <TabsContent value="new" className="mt-4">
          <NewAsset onDone={() => setTab('all')} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function ReviewQueue() {
  const t = useTranslations();
  const q = useQuery({
    queryKey: ['viz-assets', 'admin', 'pending'],
    queryFn: () => visualizerService.adminAssets({ status: 'pending' }),
  });
  return (
    <Query
      q={q}
      isEmpty={(d) => d.items.length === 0}
      empty={<p className="text-base">{t('vizAssets.queueEmpty')}</p>}
    >
      {(d) => (
        <div className="space-y-4">
          <p className="text-sm text-text-muted">{t('vizAssets.queueCount', { count: d.total })}</p>
          {d.items.map((a) => (
            <ReviewCard key={a.id} asset={a} />
          ))}
        </div>
      )}
    </Query>
  );
}

function ReviewCard({ asset }: { asset: VisualizerAsset }) {
  const t = useTranslations();
  const f = useFormat();
  const toast = useToast();
  const qc = useQueryClient();
  const [note, setNote] = React.useState('');
  const [rejecting, setRejecting] = React.useState(false);
  const review = useMutation({
    mutationFn: (status: 'approved' | 'rejected') =>
      visualizerService.reviewAsset(asset.id, status, note.trim() || undefined),
    onSuccess: (a) => {
      void qc.invalidateQueries();
      toast({
        tone: 'success',
        title: a.status === 'approved' ? t('vizAssets.approved') : t('vizAssets.rejected'),
      });
    },
  });
  return (
    <AssetCard asset={asset}>
      <div className="w-full space-y-2">
        <p className="text-sm text-text-muted">{t('vizAssets.checklist')}</p>
        {rejecting && (
          <div>
            <Label htmlFor={`note-${asset.id}`}>{t('vizAssets.rejectReason')}</Label>
            <Textarea
              id={`note-${asset.id}`}
              value={note}
              maxLength={500}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        )}
        {review.isError && <Alert tone="error">{errText(review.error, f, t('vizAssets.errors.save'))}</Alert>}
        <div className="flex flex-wrap gap-2">
          {!rejecting ? (
            <>
              <Button size="sm" onClick={() => review.mutate('approved')} loading={review.isPending}>
                <Check />
                {t('vizAssets.approve')}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setRejecting(true)}>
                <X />
                {t('vizAssets.reject')}
              </Button>
            </>
          ) : (
            <>
              <Button
                size="sm"
                variant="danger"
                disabled={!note.trim()}
                loading={review.isPending}
                onClick={() => review.mutate('rejected')}
              >
                {t('vizAssets.confirmReject')}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setRejecting(false)}>
                {t('vizAssets.cancel')}
              </Button>
            </>
          )}
        </div>
      </div>
    </AssetCard>
  );
}

function AllAssets() {
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const [status, setStatus] = React.useState<AssetStatus | ''>('');
  const [deleting, setDeleting] = React.useState<VisualizerAsset | null>(null);
  const q = useQuery({
    queryKey: ['viz-assets', 'admin', status || 'all'],
    queryFn: () => visualizerService.adminAssets(status ? { status } : {}),
  });
  const del = useMutation({
    mutationFn: (id: string) => visualizerService.deleteAsset(id),
    onSuccess: () => {
      setDeleting(null);
      void qc.invalidateQueries();
    },
  });
  return (
    <div className="space-y-4">
      <div className="max-w-xs">
        <Label htmlFor="va-status">{t('vizAssets.filterStatus')}</Label>
        <Select id="va-status" value={status} onChange={(e) => setStatus(e.target.value as AssetStatus | '')}>
          <option value="">{t('vizAssets.allStatuses')}</option>
          {(['approved', 'pending', 'rejected'] as const).map((s) => (
            <option key={s} value={s}>
              {t(`vizAssets.status.${s}`)}
            </option>
          ))}
        </Select>
      </div>
      <Query
        q={q}
        isEmpty={(d) => d.items.length === 0}
        empty={<p className="text-base">{t('vizAssets.noneYet')}</p>}
      >
        {(d) => (
          <div className="space-y-4">
            {d.items.map((a) => (
              <AssetCard key={a.id} asset={a}>
                <Button size="sm" variant="ghost" onClick={() => setDeleting(a)}>
                  <Trash2 />
                  {t('vizAssets.delete')}
                </Button>
              </AssetCard>
            ))}
          </div>
        )}
      </Query>
      <ConfirmDelete
        open={!!deleting}
        onOpenChange={(o) => {
          if (!o) {
            setDeleting(null);
            del.reset();
          }
        }}
        title={t('vizAssets.deleteTitle')}
        message={deleting ? t('vizAssets.deleteMessage', { name: deleting.product?.name ?? '' }) : ''}
        error={del.isError ? errText(del.error, f, t('vizAssets.errors.save')) : null}
        pending={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting.id)}
      />
    </div>
  );
}

function NewAsset({ onDone }: { onDone: () => void }) {
  const t = useTranslations();
  const f = useFormat();
  const toast = useToast();
  const qc = useQueryClient();
  const [text, setText] = React.useState('');
  const [query, setQuery] = React.useState('');
  const [picked, setPicked] = React.useState<ProductCard | null>(null);
  const products = useProducts({ q: query, pageSize: 12 }, { enabled: query.length > 0 });

  if (picked) {
    return (
      <div className="card space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg">{t('vizAssets.newFor', { name: f.tx(picked.name) })}</h2>
          <Button variant="ghost" onClick={() => setPicked(null)}>
            {t('vizAssets.changeProduct')}
          </Button>
        </div>
        <AssetEditor
          mode="admin"
          product={{ id: picked.id, name: f.tx(picked.name), size: picked.size }}
          onDone={() => {
            void qc.invalidateQueries();
            toast({ tone: 'success', title: t('vizAssets.saved') });
            setPicked(null);
            onDone();
          }}
          onCancel={() => setPicked(null)}
        />
      </div>
    );
  }

  return (
    <div className="card space-y-4 p-5">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(text.trim());
        }}
      >
        <div className="min-w-[240px] flex-1">
          <Label htmlFor="va-search">{t('vizAssets.findProduct')}</Label>
          <Input
            id="va-search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t('vizAssets.findPlaceholder')}
          />
        </div>
        <Button type="submit" variant="secondary">
          <Search />
          {t('vizAssets.search')}
        </Button>
      </form>
      {query && (
        <Query
          q={products}
          isEmpty={(d) => d.items.length === 0}
          empty={<p className="text-base">{t('vizAssets.noProducts')}</p>}
        >
          {(d) => (
            <ul className="divide-y divide-border rounded-ctl border border-border">
              {d.items.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                  <span>
                    <span className="font-semibold">{f.tx(p.name)}</span>
                    <span className="block text-sm text-text-muted">
                      {[p.brand, f.digits(p.size)].filter(Boolean).join(' · ')}
                      {p.visualizer ? ` · ${t('vizAssets.hasTexture')}` : ''}
                    </span>
                  </span>
                  <Button size="sm" onClick={() => setPicked(p)}>
                    {t('vizAssets.choose')}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Query>
      )}
    </div>
  );
}
