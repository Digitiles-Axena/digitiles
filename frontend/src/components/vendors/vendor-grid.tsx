'use client';
import { useTranslations } from 'next-intl';
import { BookOpen } from 'lucide-react';
import type { VendorWithSlug } from '@/contracts/vendor';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { EmptyState } from '@/components/domain/states';
import { Badge } from '@/components/ui/badge';
import { VendorLogo } from './vendor-logo';

/** Grid of curated vendors (already filtered to featured and sorted by order). */
export function VendorGrid({ vendors }: { vendors: VendorWithSlug[] }) {
  const t = useTranslations();
  const f = useFormat();
  if (vendors.length === 0)
    return <EmptyState icon={BookOpen} title={t('catalogues.emptyTitle')} body={t('catalogues.emptyBody')} />;
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="vendor-grid">
      {vendors.map((v) => (
        <li key={v.slug}>
          <Link
            href={`/catalogues/${v.slug}`}
            className="card flex items-center gap-4 p-4 transition-colors hover:border-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <VendorLogo vendor={v} alt={t('catalogues.logoAlt', { name: v.name })} size={88} />
            <span className="min-w-0 space-y-1">
              <span className="flex flex-wrap items-center gap-2 text-md font-bold">
                {v.name}
                <Badge tone="verified" icon>
                  {t('catalogues.verified')}
                </Badge>
              </span>
              <span className="block text-sm text-text-muted">{t(`partnerType.${v.partnerType}`)}</span>
              <span className="block text-sm font-semibold text-primary">
                {t('catalogues.count', { count: v.catalogues.length, n: f.num(v.catalogues.length) })}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
