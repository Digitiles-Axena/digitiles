import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

/**
 * Brand assets live in /public/brand (pre-optimised, transparent):
 *  - digitiles-logo[@2x|@3x]  icon + "DigiTiles" wordmark (aspect ≈ 3.2 : 1)
 *  - digitiles-icon[@2x]      icon only (aspect ≈ 0.94 : 1)
 * Each is shipped as WebP with a PNG fallback and 1x/2x/3x densities so phones
 * download a small file and sharp screens still get a crisp logo.
 */
const FULL = { w: 358, h: 112 }; // intrinsic size of digitiles-logo.* (1x)
const ICON = { w: 90, h: 96 }; // intrinsic size of digitiles-icon.* (1x)

/** Icon only (the tile mark). Use where horizontal space is tight. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <picture className={cn('block shrink-0', className)}>
      <source type="image/webp" srcSet="/brand/digitiles-icon.webp 1x, /brand/digitiles-icon@2x.webp 2x" />
      <img
        src="/brand/digitiles-icon.png"
        srcSet="/brand/digitiles-icon@2x.png 2x"
        width={ICON.w}
        height={ICON.h}
        alt=""
        decoding="async"
        className="h-9 w-auto sm:h-10"
      />
    </picture>
  );
}

/** Icon + wordmark. Scales by height so it never overflows narrow headers. */
function LogoFull({ className, priority }: { className?: string; priority?: boolean }) {
  return (
    <picture className={cn('block shrink-0', className)}>
      <source
        type="image/webp"
        srcSet="/brand/digitiles-logo.webp 358w, /brand/digitiles-logo@2x.webp 716w, /brand/digitiles-logo@3x.webp 1074w"
        sizes="(min-width: 768px) 128px, 104px"
      />
      <img
        src="/brand/digitiles-logo@2x.png"
        srcSet="/brand/digitiles-logo.png 358w, /brand/digitiles-logo@2x.png 716w, /brand/digitiles-logo@3x.png 1074w"
        sizes="(min-width: 768px) 128px, 104px"
        width={FULL.w}
        height={FULL.h}
        alt="DigiTiles"
        decoding="async"
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : undefined}
        className="h-8 w-auto max-w-[44vw] object-contain md:h-10"
      />
    </picture>
  );
}

/**
 * Site logo (links home).
 * - default: full logo (icon + wordmark)
 * - compact: icon only below `sm`, full logo from `sm` up (workspace sidebars/headers)
 */
export function Logo({
  compact = false,
  href = '/',
  priority = false,
}: {
  compact?: boolean;
  href?: string;
  priority?: boolean;
}) {
  return (
    <Link href={href} className="flex items-center rounded-ctl" aria-label="DigiTiles — home">
      {compact ? (
        <>
          <LogoMark className="sm:hidden" />
          <LogoFull className="hidden sm:block" priority={priority} />
        </>
      ) : (
        <LogoFull priority={priority} />
      )}
    </Link>
  );
}
