'use client';
import * as React from 'react';
import { useLocale } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FlaskConical, X } from 'lucide-react';
import { authService } from '@/services/auth';
import { devService } from '@/services/content';
import { DEMO_IDENTITIES } from '@/mocks/fixtures/people';
import { Button } from '@/components/ui/button';
import { useRouter } from '@/i18n/navigation';
import { useSession } from '@/hooks/use-session';
import { cn } from '@/lib/utils';
import { DEMO_CODE, DEMO_PASSWORD } from '@/lib/demo';

/**
 * DEV-ONLY "Sign in as" panel + mock controls (latency, failure rate, reset, expire session).
 * Rendered only when NODE_ENV !== 'production' AND mocks are on — absent from production builds.
 */
export function DevPanel() {
  const locale = useLocale() as 'bn' | 'en';
  const [open, setOpen] = React.useState(false);
  const router = useRouter();
  const qc = useQueryClient();
  const { session } = useSession();
  const settings = useQuery({ queryKey: ['dev-settings'], queryFn: devService.settings, enabled: open });
  const save = useMutation({
    mutationFn: devService.saveSettings,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['dev-settings'] }),
  });
  const signIn = useMutation({
    mutationFn: authService.demoLogin,
    onSuccess: async (r) => {
      await qc.invalidateQueries();
      setOpen(false);
      router.push(r.redirectTo);
    },
  });

  return (
    <div className="fixed bottom-20 left-3 z-[55] md:bottom-4">
      {!open ? (
        <button
          onClick={() => setOpen(true)}
          className="flex items-center gap-1.5 rounded-pill border border-border bg-navy px-3 py-2 text-xs font-semibold text-white shadow-overlay"
          aria-label="Open developer panel"
          data-testid="dev-panel-open"
        >
          <FlaskConical className="size-3.5" /> Dev
        </button>
      ) : (
        <div
          className="w-[300px] rounded-card border border-border bg-card p-3 shadow-overlay"
          role="dialog"
          aria-label="Developer panel"
        >
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-bold">Sign in as (dev only)</p>
            <button onClick={() => setOpen(false)} aria-label="Close">
              <X className="size-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {DEMO_IDENTITIES.map((d) => (
              <button
                key={d.id}
                onClick={() => signIn.mutate(d.id)}
                data-testid={`signin-${d.id}`}
                className={cn(
                  'rounded-ctl border border-border px-2 py-1.5 text-left text-xs hover:border-primary hover:bg-primary-tint',
                  session?.user.id === d.id && 'border-primary bg-primary-tint',
                )}
              >
                {d.label[locale]}
              </button>
            ))}
          </div>
          <div className="mt-3 space-y-2 border-t border-border pt-3 text-xs">
            <label className="flex items-center justify-between gap-2">
              Latency (ms)
              <input
                type="number"
                min={0}
                max={5000}
                step={100}
                className="h-8 w-20 rounded border border-border bg-card px-2"
                defaultValue={settings.data?.latencyMs ?? 250}
                key={`l${settings.data?.latencyMs}`}
                onBlur={(e) => save.mutate({ latencyMs: Number(e.target.value) })}
              />
            </label>
            <label className="flex items-center justify-between gap-2">
              Random failure rate
              <select
                className="h-8 rounded border border-border bg-card px-2"
                value={settings.data?.failureRate ?? 0}
                onChange={(e) => save.mutate({ failureRate: Number(e.target.value) })}
              >
                {[0, 0.1, 0.3, 0.5, 1].map((v) => (
                  <option key={v} value={v}>
                    {v * 100}%
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-wrap gap-1.5 pt-1">
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  await authService.logout();
                  await qc.invalidateQueries();
                  router.push('/');
                }}
              >
                Sign out
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  await authService.expire();
                  await qc.invalidateQueries();
                }}
              >
                Expire session
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={async () => {
                  await devService.reset();
                  qc.clear();
                  window.location.reload();
                }}
                data-testid="dev-reset"
              >
                Reset demo data
              </Button>
            </div>
            <p className="pt-1 text-2xs text-text-muted">
              {DEMO_PASSWORD
                ? `Password for all demo accounts: ${DEMO_PASSWORD} · OTP/MFA: ${DEMO_CODE} · `
                : 'Demo sign-in is off in this build · '}
              <a className="underline" href={`/${locale}/design-preview`}>
                Design preview
              </a>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
