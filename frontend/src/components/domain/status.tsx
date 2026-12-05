'use client';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';

type Tone = 'verified' | 'pending' | 'rejected' | 'neutral' | 'primary' | 'dark';
const TONE: Record<string, Tone> = {
  approved: 'verified',
  published: 'verified',
  delivered: 'verified',
  accepted: 'verified',
  completed: 'verified',
  reviewed: 'verified',
  active: 'verified',
  clean: 'verified',
  quoted: 'verified',
  resolved: 'verified',
  low: 'verified',
  pending: 'pending',
  submitted: 'pending',
  in_review: 'pending',
  needs_info: 'pending',
  needs_changes: 'pending',
  placed: 'pending',
  requested: 'pending',
  sent: 'pending',
  open: 'pending',
  review: 'pending',
  return_requested: 'pending',
  issue_open: 'pending',
  medium: 'pending',
  unverified: 'pending',
  new: 'primary',
  rejected: 'rejected',
  suspended: 'rejected',
  cancelled: 'rejected',
  declined: 'rejected',
  expired: 'rejected',
  refunded: 'rejected',
  high: 'rejected',
  infected: 'rejected',
  confirmed: 'primary',
  preparing: 'primary',
  picked_up: 'primary',
  in_transit: 'primary',
  scheduled: 'primary',
  in_progress: 'primary',
  draft: 'neutral',
  superseded: 'neutral',
  closed: 'neutral',
  unpublished: 'neutral',
  on_hold: 'neutral',
};

/** One status → badge mapping for every state machine (labels live under status.*). */
export function StatusChip({ status, className }: { status: string; className?: string }) {
  const t = useTranslations();
  const tone = TONE[status] ?? 'neutral';
  return (
    <Badge tone={tone} icon={['approved', 'published'].includes(status)} className={className}>
      {t(`status.${status}` as 'status.pending')}
    </Badge>
  );
}

export function VerifiedBadge({ small }: { small?: boolean }) {
  const t = useTranslations();
  return (
    <Badge tone="verified" icon className={small ? 'h-6 px-2' : undefined}>
      {t('trust.verified')}
    </Badge>
  );
}
