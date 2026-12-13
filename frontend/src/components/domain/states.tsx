'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Inbox, Lock, RefreshCw, SearchX, ShieldAlert, Timer, WifiOff } from 'lucide-react';
import type { UseQueryResult } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/feedback';
import { Link } from '@/i18n/navigation';
import { ApiError } from '@/services/http';
import { cn, tx } from '@/lib/utils';

export function EmptyState({
  title,
  body,
  action,
  icon: Icon = Inbox,
  className,
}: {
  title?: React.ReactNode;
  body?: React.ReactNode;
  action?: React.ReactNode;
  icon?: React.ElementType;
  className?: string;
}) {
  const t = useTranslations();
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-card border border-dashed border-border bg-card px-6 py-10 text-center',
        className,
      )}
    >
      <span className="mb-3 grid size-11 place-items-center rounded-full bg-fill-subtle text-text-muted">
        <Icon className="size-5" aria-hidden />
      </span>
      <p className="font-semibold">{title ?? t('states.emptyTitle')}</p>
      <p className="mt-1 max-w-sm text-sm text-text-muted">{body ?? t('states.empty')}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function NoResults({ onReset }: { onReset?: () => void }) {
  const t = useTranslations();
  return (
    <EmptyState
      icon={SearchX}
      title={t('states.noResultsTitle')}
      body={t('states.noResults')}
      action={
        onReset && (
          <Button variant="secondary" onClick={onReset}>
            {t('actions.clearFilters')}
          </Button>
        )
      }
    />
  );
}

/** Maps API error codes to the shared states (Section 13). */
export function ErrorState({
  error,
  onRetry,
  className,
}: {
  error: unknown;
  onRetry?: () => void;
  className?: string;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const e = error instanceof ApiError ? error : null;
  const code = e?.code ?? 'SERVER_ERROR';
  if (code === 'PERMISSION_DENIED') return <AccessDenied />;
  if (code === 'SESSION_EXPIRED' || code === 'UNAUTHENTICATED') return <SignInRequired />;
  const Icon = code === 'OFFLINE' ? WifiOff : code === 'NOT_FOUND' ? SearchX : ShieldAlert;
  const title =
    code === 'OFFLINE'
      ? t('states.offlineTitle')
      : code === 'NOT_FOUND'
        ? t('states.notFoundTitle')
        : code === 'CONTRACT_MISMATCH'
          ? t('states.contractTitle')
          : t('states.errorTitle');
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center rounded-card border border-danger/25 bg-card px-6 py-10 text-center',
        className,
      )}
    >
      <span className="mb-3 grid size-11 place-items-center rounded-full bg-danger-tint text-danger">
        <Icon className="size-5" aria-hidden />
      </span>
      <p className="font-semibold">{title}</p>
      <p className="mt-1 max-w-md text-sm text-text-muted">{e ? tx(e.text, locale) : t('states.error')}</p>
      {e && <p className="mt-1 font-mono text-2xs text-text-muted">{e.code}</p>}
      {onRetry && code !== 'NOT_FOUND' && (
        <Button variant="secondary" className="mt-4" onClick={onRetry}>
          <RefreshCw />
          {t('actions.retry')}
        </Button>
      )}
    </div>
  );
}

export function AccessDenied({ reason }: { reason?: string }) {
  const t = useTranslations();
  return (
    <div
      role="alert"
      data-gateway="denied"
      className="mx-auto flex max-w-lg flex-col items-center rounded-card border border-border bg-card px-6 py-12 text-center"
    >
      <span className="mb-3 grid size-12 place-items-center rounded-full bg-danger-tint text-danger">
        <Lock className="size-5" aria-hidden />
      </span>
      <h1 className="text-lg">{t('states.deniedTitle')}</h1>
      <p className="mt-1 text-sm text-text-muted">{reason ?? t('states.denied')}</p>
      <Button asChild variant="secondary" className="mt-5">
        <Link href="/">{t('actions.goHome')}</Link>
      </Button>
    </div>
  );
}

export function SignInRequired({ next }: { next?: string }) {
  const t = useTranslations();
  const href = next ? `/login?next=${encodeURIComponent(next)}` : '/login';
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center rounded-card border border-border bg-card px-6 py-12 text-center">
      <span className="mb-3 grid size-12 place-items-center rounded-full bg-primary-tint text-primary-on-tint">
        <Timer className="size-5" aria-hidden />
      </span>
      <h1 className="text-lg">{t('states.signInTitle')}</h1>
      <p className="mt-1 text-sm text-text-muted">{t('states.signIn')}</p>
      <Button asChild className="mt-5">
        <Link href={href}>{t('nav.login')}</Link>
      </Button>
    </div>
  );
}

export function ListSkeleton({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('space-y-3', className)} aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-16 w-full" />
      ))}
    </div>
  );
}
export function GridSkeleton({ count = 8, className }: { count?: number; className?: string }) {
  return (
    <div
      className={cn('grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 xl:grid-cols-4', className)}
      aria-busy="true"
    >
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="card overflow-hidden">
          <Skeleton className="h-32 rounded-none md:h-40" />
          <div className="space-y-2 p-3">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
            <Skeleton className="h-9 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Loading → error → empty → content, for any TanStack query. */
export function Query<T>({
  q,
  children,
  loading,
  empty,
  isEmpty,
}: {
  q: Pick<UseQueryResult<T>, 'data' | 'error' | 'isLoading' | 'refetch' | 'isError'>;
  children: (data: T) => React.ReactNode;
  loading?: React.ReactNode;
  empty?: React.ReactNode;
  isEmpty?: (d: T) => boolean;
}) {
  if (q.isLoading) return <>{loading ?? <ListSkeleton />}</>;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.data === undefined) return <>{loading ?? <ListSkeleton />}</>;
  if (isEmpty?.(q.data)) return <>{empty ?? <EmptyState />}</>;
  return <>{children(q.data)}</>;
}
