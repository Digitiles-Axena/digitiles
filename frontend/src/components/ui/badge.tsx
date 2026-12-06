import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { BadgeCheck, Clock, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

/** 26 px pills (Section 4). Verified / Pending / Rejected use the contrast-corrected text tokens. */
export const badgeVariants = cva(
  'inline-flex h-badge items-center gap-1 whitespace-nowrap rounded-pill px-3 text-xs font-semibold',
  {
    variants: {
      tone: {
        verified: 'bg-success-tint text-success-fg',
        pending: 'bg-warning-tint text-warning-fg',
        rejected: 'bg-danger-tint text-danger',
        neutral: 'bg-fill-subtle text-text',
        primary: 'bg-primary-tint text-primary-on-tint',
        dark: 'bg-navy text-white',
        outline: 'border border-border bg-card text-text',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

export function Badge({
  className,
  tone,
  icon,
  children,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants> & { icon?: boolean }) {
  const Icon =
    tone === 'verified' ? BadgeCheck : tone === 'pending' ? Clock : tone === 'rejected' ? XCircle : null;
  return (
    <span className={cn(badgeVariants({ tone }), className)} {...props}>
      {icon && Icon && <Icon className="size-3.5" aria-hidden />}
      {children}
    </span>
  );
}
