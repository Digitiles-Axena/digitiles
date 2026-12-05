'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { bookingService } from '@/services/commerce';
import { reviewSchema } from '@/contracts/forms';
import { useMyBookings } from '@/hooks/use-api';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { StatusChip } from '@/components/domain/status';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Label, Textarea } from '@/components/ui/input';
import { Alert } from '@/components/ui/feedback';
import { districtName } from '@/lib/geo';
import { cn } from '@/lib/utils';

export default function MyBookings() {
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const q = useMyBookings();
  const [reviewFor, setReviewFor] = React.useState<string | null>(null);
  const [rating, setRating] = React.useState(5);
  const [body, setBody] = React.useState('');
  const [err, setErr] = React.useState<string | null>(null);
  const cancel = useMutation({
    mutationFn: bookingService.cancel,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['my-bookings'] }),
  });
  const review = useMutation({
    mutationFn: () => bookingService.review(reviewFor!, rating, body),
    onSuccess: () => {
      setReviewFor(null);
      setBody('');
      void qc.invalidateQueries({ queryKey: ['my-bookings'] });
    },
  });
  return (
    <div>
      <PageHeader
        title={t('booking.mineTitle')}
        subtitle={t('booking.mineSub')}
        actions={
          <Button asChild variant="secondary">
            <Link href="/professionals">{t('home.findPro')}</Link>
          </Button>
        }
      />
      <Query q={q} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title={t('booking.empty')} />}>
        {(d) => (
          <ul className="space-y-3">
            {d.items.map((b) => (
              <li key={b.id} className="card flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {f.tx(b.serviceTitle)} — {b.professionalName}
                  </p>
                  <p className="text-sm text-text-muted">
                    #{b.code} • {f.date(b.date)} • {t(`slot.${b.slot}`)} • {b.area},{' '}
                    {districtName(b.district, f.locale)}
                  </p>
                  {b.quote !== null && (
                    <p className="text-sm">{t('booking.quote', { amount: f.money(b.quote) })}</p>
                  )}
                </div>
                <StatusChip status={b.status} />
                {b.projectId && (
                  <Button asChild variant="ghost" size="sm">
                    <Link href={`/account/projects/${b.projectId}`}>{t('booking.project')}</Link>
                  </Button>
                )}
                {(b.status === 'requested' || b.status === 'accepted' || b.status === 'scheduled') && (
                  <Button
                    variant="ghost"
                    size="sm"
                    loading={cancel.isPending && cancel.variables === b.id}
                    onClick={() => cancel.mutate(b.id)}
                  >
                    {t('actions.cancel')}
                  </Button>
                )}
                {b.status === 'completed' && (
                  <Button size="sm" onClick={() => setReviewFor(b.id)}>
                    {t('booking.review')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Query>
      <Dialog open={!!reviewFor} onOpenChange={(o) => !o && setReviewFor(null)}>
        <DialogContent title={t('booking.review')} closeLabel={t('actions.close')}>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const p = reviewSchema.safeParse({ rating, body });
              if (!p.success) return setErr(p.error.issues[0].message);
              setErr(null);
              review.mutate();
            }}
          >
            <fieldset>
              <legend className="mb-1 text-sm font-semibold">{t('booking.rating')}</legend>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={t('booking.stars', { n })}
                    aria-pressed={rating === n}
                    onClick={() => setRating(n)}
                    className={cn('text-2xl', n <= rating ? 'text-primary' : 'text-border')}
                  >
                    ★
                  </button>
                ))}
              </div>
            </fieldset>
            <div>
              <Label htmlFor="rv-body">{t('booking.reviewBody')}</Label>
              <Textarea id="rv-body" rows={4} value={body} onChange={(e) => setBody(e.target.value)} />
            </div>
            {err && <Alert tone="error">{t(err as 'validation.required')}</Alert>}
            <Button type="submit" loading={review.isPending}>
              {t('actions.submit')}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
