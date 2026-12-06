import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

/** 38 px navy rounded square with a 24 px primary square + wordmark + tagline (Section 4). */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn('grid size-[38px] shrink-0 place-items-center rounded-[9px] bg-navy', className)}
      aria-hidden
    >
      <span className="size-6 rounded-[5px] bg-primary" />
    </span>
  );
}
export function Logo({ compact = false, href = '/' }: { compact?: boolean; href?: string }) {
  const t = useTranslations();
  return (
    <Link href={href} className="flex items-center gap-3 rounded-ctl" aria-label="DigiTiles — home">
      <LogoMark />
      <span className="leading-none">
        <span className="block text-logo font-extrabold tracking-tight text-text">DigiTiles</span>
        {!compact && <span className="mt-0.5 block text-2xs text-text-muted">{t('brand.tagline')}</span>}
      </span>
    </Link>
  );
}
