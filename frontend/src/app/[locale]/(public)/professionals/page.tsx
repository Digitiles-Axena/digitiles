'use client';
import * as React from 'react';
import { Suspense } from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { MapPin } from 'lucide-react';
import { useProfessionals } from '@/hooks/use-api';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader, Pagination, Stars } from '@/components/domain/blocks';
import { Query, EmptyState, ListSkeleton } from '@/components/domain/states';
import { Badge } from '@/components/ui/badge';
import { Input, Select } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { DISTRICTS, districtName } from '@/lib/geo';
import { cn } from '@/lib/utils';

const PROFESSIONS = ['engineer', 'contractor', 'mistri', 'skilled_worker'] as const;

function List() {
  const t = useTranslations();
  const f = useFormat();
  const sp = useSearchParams();
  const [profession, setProfession] = React.useState(sp.get('profession') ?? '');
  const [district, setDistrict] = React.useState('');
  const [q, setQ] = React.useState(sp.get('q') ?? '');
  const [page, setPage] = React.useState(1);
  const list = useProfessionals({
    profession: profession || undefined,
    district: district || undefined,
    q: q || undefined,
    page,
  });
  return (
    <>
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label={t('pro.profession')}>
        {['', ...PROFESSIONS].map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={profession === p}
            onClick={() => {
              setProfession(p);
              setPage(1);
            }}
            className={cn(
              'min-h-[36px] rounded-pill border px-4 text-sm font-semibold',
              profession === p ? 'border-primary bg-primary-tint text-primary-on-tint' : 'border-border',
            )}
          >
            {p ? t(`profession.${p}`) : t('market.all')}
          </button>
        ))}
      </div>
      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_220px]">
        <Input
          type="search"
          aria-label={t('pro.search')}
          placeholder={t('pro.search')}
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
                <li key={p.id} className="card flex flex-col p-4">
                  <div className="flex items-center gap-3">
                    <span
                      className="grid size-12 shrink-0 place-items-center rounded-full bg-primary-tint text-lg font-bold text-primary-on-tint"
                      aria-hidden
                    >
                      {p.name.replace('Engr. ', '').slice(0, 1)}
                    </span>
                    <div>
                      <Link href={`/professionals/${p.slug}`} className="font-semibold hover:text-primary">
                        {p.name}
                      </Link>
                      <p className="text-sm text-text-muted">
                        {t(`profession.${p.profession}`)} • {t('pro.years', { n: f.num(p.years) })}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Badge tone="verified" icon>
                      {t('trust.verified')}
                    </Badge>
                    <Stars value={p.rating} count={p.reviewCount} />
                  </div>
                  <p className="mt-2 flex items-center gap-1 text-sm text-text-muted">
                    <MapPin className="size-3.5" aria-hidden />
                    {p.serviceAreas.map((x) => districtName(x, f.locale)).join(', ')}
                  </p>
                  <p className="mt-1 text-sm">{t('pro.rateFrom', { amount: f.money(p.rateFrom) })}</p>
                  <div className="mt-auto flex gap-2 pt-3">
                    <Button asChild variant="secondary" size="sm" className="flex-1">
                      <Link href={`/professionals/${p.slug}`}>{t('pro.viewProfile')}</Link>
                    </Button>
                    <Button asChild size="sm" className="flex-1">
                      <Link href={`/professionals/${p.slug}/book`}>{t('pro.book')}</Link>
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
            <Pagination page={page} pageSize={d.pageSize} total={d.total} onPage={setPage} />
          </>
        )}
      </Query>
    </>
  );
}

export default function ProfessionalsPage() {
  const t = useTranslations();
  return (
    <div className="container pb-20 pt-6">
      <PageHeader
        title={t('pro.directoryTitle')}
        subtitle={t('pro.directorySub')}
        crumbs={[{ label: t('nav.home'), href: '/' }, { label: t('pro.directoryTitle') }]}
      />
      <Suspense fallback={<ListSkeleton />}>
        <List />
      </Suspense>
    </div>
  );
}
