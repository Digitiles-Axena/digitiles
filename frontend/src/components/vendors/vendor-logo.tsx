import type { VendorWithSlug } from '@/contracts/vendor';
import { vendorLogo } from '@/services/vendors';
import { cn } from '@/lib/utils';

/** Vendor logo, or a monogram while the logo is still a placeholder. */
export function VendorLogo({
  vendor,
  alt,
  size = 56,
  className,
}: {
  vendor: Pick<VendorWithSlug, 'logo' | 'name'>;
  alt: string;
  size?: number;
  className?: string;
}) {
  const src = vendorLogo(vendor);
  if (src)
    return (
      // Plain <img>: same-origin static file, explicit size (no next/image loader on Workers).
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={alt}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        className={cn('shrink-0 rounded-ctl border border-border bg-white object-contain p-1', className)}
      />
    );
  const initials = vendor.name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
      className={cn(
        'grid shrink-0 place-items-center rounded-ctl bg-navy font-extrabold text-white',
        className,
      )}
    >
      {initials}
    </span>
  );
}
