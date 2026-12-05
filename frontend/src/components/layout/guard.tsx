'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Clock, FileWarning, ShieldX, UserPlus } from 'lucide-react';
import type { Workspace } from '@/contracts';
import { guardWorkspace } from '@/domain/access';
import { useSession } from '@/hooks/use-session';
import { usePathname, useRouter, Link } from '@/i18n/navigation';
import { AccessDenied, ErrorState } from '@/components/domain/states';
import { Skeleton } from '@/components/ui/feedback';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/domain/logo';

/**
 * Route guard: reads role + status from the session response and redirects / renders the right state.
 * Convenience only — the API re-checks every request (Section 5 rule 6).
 */
export function WorkspaceGuard({
  workspace,
  children,
  loginPath = '/login',
}: {
  workspace: Workspace;
  children: React.ReactNode;
  loginPath?: string;
}) {
  const { session, isLoading, isError, error, refetch } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const result = session && !session.mfaPending ? guardWorkspace(session.roles, workspace) : null;
  const needsLogin = !isLoading && !isError && (!session || session.mfaPending);
  React.useEffect(() => {
    if (needsLogin)
      router.replace(
        `${session?.mfaPending ? '/admin/mfa' : loginPath}?next=${encodeURIComponent(pathname)}`,
      );
  }, [needsLogin, loginPath, pathname, router, session?.mfaPending]);

  if (isLoading || needsLogin) return <GuardSkeleton />;
  if (isError)
    return (
      <div className="container py-10">
        <ErrorState error={error} onRetry={() => refetch()} />
      </div>
    );
  if (result?.allow) return <>{children}</>;
  if (workspace === 'admin' || workspace === 'customer')
    return (
      <GateFrame>
        <AccessDenied />
      </GateFrame>
    );
  return (
    <GateFrame>
      <GatewayStatus
        workspace={workspace}
        reason={result && !result.allow ? result.reason : 'no_role'}
        note={session?.roles.find((r) => r.role === workspace)?.reason}
      />
    </GateFrame>
  );
}

function GuardSkeleton() {
  return (
    <div className="p-6" aria-busy="true">
      <Skeleton className="mb-6 h-10 w-64" />
      <div className="grid gap-4 md:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <Skeleton className="mt-6 h-64" />
    </div>
  );
}

function GateFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="border-b border-border bg-card">
        <div className="container flex h-header items-center">
          <Logo />
        </div>
      </header>
      <main id="main" className="container py-10">
        {children}
      </main>
    </div>
  );
}

/** Gateway states DT-100/101 (partner) and DT-141/142 (professional). */
export function GatewayStatus({
  workspace,
  reason,
  note,
}: {
  workspace: 'partner' | 'professional';
  reason: string;
  note?: string;
}) {
  const t = useTranslations();
  const ws = workspace === 'partner' ? 'partner' : 'pro';
  const map = {
    pending: { icon: Clock, tone: 'bg-warning-tint text-warning-fg' },
    needs_info: { icon: FileWarning, tone: 'bg-warning-tint text-warning-fg' },
    rejected: { icon: ShieldX, tone: 'bg-danger-tint text-danger' },
    suspended: { icon: ShieldX, tone: 'bg-danger-tint text-danger' },
    no_role: { icon: UserPlus, tone: 'bg-primary-tint text-primary-on-tint' },
    unauthenticated: { icon: UserPlus, tone: 'bg-primary-tint text-primary-on-tint' },
  } as const;
  const m = map[reason as keyof typeof map] ?? map.no_role;
  return (
    <div
      className="mx-auto max-w-xl rounded-card border border-border bg-card p-8 text-center"
      data-testid={`gateway-${reason}`}
      data-gateway={reason}
    >
      <span className={`mx-auto mb-4 grid size-14 place-items-center rounded-full ${m.tone}`}>
        <m.icon className="size-6" aria-hidden />
      </span>
      <h1 className="text-lg">
        {t(`gateway.${reason}.title` as 'gateway.pending.title', { ws: t(`workspace.${workspace}`) })}
      </h1>
      <p className="mt-2 text-base text-text-muted">
        {t(`gateway.${reason}.body` as 'gateway.pending.body', { ws: t(`workspace.${workspace}`) })}
      </p>
      {note && (
        <p className="mt-3 rounded-ctl bg-fill-subtle p-3 text-sm">
          <span className="font-semibold">{t('gateway.reason')}:</span> {note}
        </p>
      )}
      <ol className="mx-auto mt-6 max-w-sm space-y-2 text-left text-sm">
        {(['submitted', 'review', 'decision'] as const).map((s, i) => (
          <li key={s} className="flex items-center gap-2">
            <span
              className={`grid size-6 place-items-center rounded-full text-xs font-bold ${i === 0 || reason !== 'pending' ? 'bg-success text-white' : i === 1 ? 'bg-primary text-primary-fg' : 'bg-fill-subtle text-text-muted'}`}
            >
              {i + 1}
            </span>
            {t(`gateway.step.${s}`)}
          </li>
        ))}
      </ol>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        {(reason === 'no_role' || reason === 'rejected' || reason === 'needs_info') && (
          <Button asChild>
            <Link href={`/apply-role?role=${workspace}`}>
              {t(
                reason === 'no_role'
                  ? (`gateway.apply.${ws}` as 'gateway.apply.partner')
                  : 'gateway.resubmit',
              )}
            </Link>
          </Button>
        )}
        <Button asChild variant="secondary">
          <Link href="/help">{t('nav.help')}</Link>
        </Button>
        <Button asChild variant="ghost">
          <Link href="/">{t('actions.goHome')}</Link>
        </Button>
      </div>
    </div>
  );
}
