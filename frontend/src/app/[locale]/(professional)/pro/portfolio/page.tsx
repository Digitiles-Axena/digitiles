'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { proService } from '@/services/professional';
import { useFormat } from '@/hooks/use-format';
import { PageHeader } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { TileSwatch } from '@/components/domain/tile-swatch';
import { UploadControl, type Uploaded } from '@/components/domain/upload';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { plain } from '@/lib/utils';

export default function ProPortfolio() {
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['pro-me'], queryFn: proService.me });
  const [n, setN] = React.useState({
    titleBn: '',
    titleEn: '',
    location: '',
    year: String(new Date().getFullYear()),
  });
  const [files, setFiles] = React.useState<Uploaded[]>([]);
  const add = useMutation({
    mutationFn: () =>
      proService.addPortfolio({
        title: { bn: plain(n.titleBn), en: plain(n.titleEn) },
        location: plain(n.location),
        year: Number(n.year),
        fileIds: files.map((x) => x.id),
      }),
    onSuccess: () => {
      setN({ ...n, titleBn: '', titleEn: '', location: '' });
      void qc.invalidateQueries({ queryKey: ['pro-me'] });
    },
  });
  const valid = n.titleBn.trim() && n.titleEn.trim() && n.location.trim();
  return (
    <div className="space-y-6">
      <PageHeader title={t('ws.portfolio')} subtitle={t('pro.portfolioSub')} />
      <Query
        q={q}
        isEmpty={(d) => !d.professional?.portfolio.length}
        empty={<EmptyState title={t('pro.noPortfolio')} />}
      >
        {(d) => (
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {d.professional!.portfolio.map((x) => (
              <li key={x.id} className="card overflow-hidden">
                <div className="h-28">
                  <TileSwatch swatch={x.swatch} seed={x.id} />
                </div>
                <div className="p-3">
                  <p className="text-sm font-semibold">{f.tx(x.title)}</p>
                  <p className="text-xs text-text-muted">
                    {x.location} • {f.num(x.year, { useGrouping: false })}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Query>
      <form
        className="card grid max-w-3xl gap-3 p-5 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) add.mutate();
        }}
      >
        <h2 className="text-lg sm:col-span-2">{t('pro.addPortfolio')}</h2>
        <div>
          <Label htmlFor="pf-bn">{t('pro.titleBn')}</Label>
          <Input
            id="pf-bn"
            lang="bn"
            value={n.titleBn}
            onChange={(e) => setN({ ...n, titleBn: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="pf-en">{t('pro.titleEn')}</Label>
          <Input
            id="pf-en"
            lang="en"
            value={n.titleEn}
            onChange={(e) => setN({ ...n, titleEn: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="pf-loc">{t('pro.location')}</Label>
          <Input id="pf-loc" value={n.location} onChange={(e) => setN({ ...n, location: e.target.value })} />
        </div>
        <div>
          <Label htmlFor="pf-year">{t('pro.year')}</Label>
          <Input
            id="pf-year"
            type="number"
            value={n.year}
            onChange={(e) => setN({ ...n, year: e.target.value })}
          />
        </div>
        <div className="sm:col-span-2">
          <UploadControl onChange={setFiles} max={6} accept={['image/jpeg', 'image/png', 'image/webp']} />
        </div>
        <Button type="submit" disabled={!valid} loading={add.isPending} className="w-fit">
          {t('actions.add')}
        </Button>
      </form>
    </div>
  );
}
