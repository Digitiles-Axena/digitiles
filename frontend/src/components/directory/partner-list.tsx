'use client';
import { dealerLogo } from '@/lib/dealer-logos';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { MapPin, Truck } from 'lucide-react';
import type { PartnerType } from '@/contracts';
import { usePartners } from '@/hooks/use-api';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader, Pagination, Stars } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { TileSwatch } from '@/components/domain/tile-swatch';
import { Badge } from '@/components/ui/badge';
import { Input, Select } from '@/components/ui/input';
import { DISTRICTS, districtName } from '@/lib/geo';

export function PartnerDirectory({ type }: { type: PartnerType }) {
  const t = useTranslations();
  const f = useFormat();
  const [q, setQ] = React.useState('');
  const [district, setDistrict] = React.useState('');
  const [page, setPage] = React.useState(1);
  const list = usePartners({ type, q: q || undefined, district: district || undefined, page });
  return (
    <div className="container pb-20 pt-6">
      <PageHeader
        title={t(`directory.${type}.title`)}
        subtitle={t(`directory.${type}.subtitle`)}
        crumbs={[{ label: t('nav.home'), href: '/' }, { label: t(`directory.${type}.title`) }]}
      />
      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_220px]">
        <Input
          type="search"
          aria-label={t('directory.search')}
          placeholder={t('directory.search')}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
        <Select
          aria-label={t('form.district')}
          value={district}
          onChange={(e) => {
            setDistrict(e.target.value);
            setPage(1);
          }}
        >
          <option value="">{t('market.allDistricts')}</option>
          {DISTRICTS.map((d) => (
            <option key={d.id} value={d.id}>
              {d[f.locale]}
            </option>
          ))}
        </Select>
      </div>
      <Query
        q={list}
        isEmpty={(d) => d.items.length === 0}
        empty={<EmptyState title={t('directory.empty')} />}
      >
        {(d) => (
          <>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {d.items.map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/dealers/${p.slug}`}
                    className="card block overflow-hidden hover:border-primary"
                  >
                    {dealerLogo(p.id) ? (
                      <div className="h-32 border-b border-border bg-white p-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={dealerLogo(p.id)!} alt="" className="size-full object-contain" />
                      </div>
                    ) : (
                      <div className="h-20">
                        <TileSwatch swatch={p.swatch} seed={p.id} />
                      </div>
                    )}
                    <div className="space-y-1.5 p-4">
                      <p className="flex flex-wrap items-center gap-2 font-semibold">
                        {p.name}
                        {p.verification === 'approved' && (
                          <Badge tone="verified" icon>
                            {t('trust.verified')}
                          </Badge>
                        )}
                      </p>
                      {(p.area || p.district) && (
                        <p className="flex items-center gap-1 text-sm text-text-muted">
                          <MapPin className="size-3.5" aria-hidden />
                          {[p.area, p.district && districtName(p.district, f.locale)]
                            .filter(Boolean)
                            .join(', ')}
                        </p>
                      )}
                      <Stars value={p.rating} count={p.reviewCount} />
                      {p.brands.length > 0 && (
                        <p className="text-sm text-text-muted">{p.brands.slice(0, 4).join(' • ')}</p>
                      )}
                      {p.fleet && (
                        <p className="flex items-center gap-1 text-sm">
                          <Truck className="size-3.5" aria-hidden />
                          {p.fleet.map((x) => `${x.type} ×${f.num(x.count)}`).join(', ')}
                        </p>
                      )}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            <Pagination page={page} pageSize={d.pageSize} total={d.total} onPage={setPage} />
          </>
        )}
      </Query>
    </div>
  );
}
