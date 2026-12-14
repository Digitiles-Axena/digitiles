import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

/** Official DigiTiles brand (Build Smarter. Live Better.) — crisp SVG in /public/brand. */
export function LogoMark({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/brand/digitiles-icon.svg" alt="" width={96} height={96} decoding="async" className={cn('h-9 w-auto shrink-0 sm:h-10', className)} />
  );
}

function LogoFull({ className, priority }: { className?: string; priority?: boolean }) {
  const img = (src: string, cls: string) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="DigiTiles — Build Smarter. Live Better." width={774} height={240} decoding="async"
      loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined}
      className={cn('h-9 w-auto max-w-[52vw] object-contain md:h-11', cls)} />
  );
  return (
    <span className={cn('block shrink-0', className)}>
      {img('/brand/digitiles-logo.svg', 'dark:hidden')}
      {img('/brand/digitiles-logo-reversed.svg', 'hidden dark:block')}
    </span>
  );
}

export function Logo({ compact = false, href = '/', priority = false }: { compact?: boolean; href?: string; priority?: boolean }) {
  return (
    <Link href={href} className="flex min-w-0 items-center rounded-ctl" aria-label="DigiTiles — home">
      {compact ? (<><LogoMark className="sm:hidden" /><LogoFull className="hidden sm:block" priority={priority} /></>) : <LogoFull priority={priority} />}
    </Link>
  );
}
