'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { LogOut, ShieldCheck } from 'lucide-react';
import { authService } from '@/services/auth';
import { useSession } from '@/hooks/use-session';
import { useFormat } from '@/hooks/use-format';
import { useRouter } from '@/i18n/navigation';
import { PageHeader } from '@/components/domain/blocks';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/checkbox';
import { Alert } from '@/components/ui/feedback';
import { usePrefs } from '@/components/providers';

/** Shared settings/security page for workspaces. Password change & 2FA enrolment are backend features (staged). */
export function SecuritySettings() {
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const router = useRouter();
  const { session } = useSession();
  const prefs = usePrefs();
  const [notify, setNotify] = React.useState({ email: true, sms: true });
  const logout = useMutation({
    mutationFn: authService.logout,
    onSuccess: async () => {
      await qc.invalidateQueries();
      router.replace('/');
    },
  });
  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title={t('ws.settings')} />
      <section className="card space-y-3 p-5">
        <h2 className="text-lg">{t('settings.notifications')}</h2>
        {(['email', 'sms'] as const).map((k) => (
          <label key={k} className="flex items-center justify-between">
            <span>{t(`settings.notify.${k}`)}</span>
            <Switch checked={notify[k]} onCheckedChange={(c) => setNotify((n) => ({ ...n, [k]: c }))} />
          </label>
        ))}
        <p className="text-sm text-text-muted">{t('settings.localOnly')}</p>
      </section>
      <section className="card space-y-3 p-5">
        <h2 className="text-lg">{t('profile.prefs')}</h2>
        <label className="flex items-center justify-between">
          <span>{t('profile.latinDigits')}</span>
          <Switch checked={prefs.latinDigits} onCheckedChange={prefs.setLatinDigits} />
        </label>
        <label className="flex items-center justify-between">
          <span>{t('profile.dark')}</span>
          <Switch
            checked={prefs.theme === 'dark'}
            onCheckedChange={(c) => prefs.setTheme(c ? 'dark' : 'light')}
          />
        </label>
      </section>
      <section className="card space-y-3 p-5">
        <h2 className="flex items-center gap-2 text-lg">
          <ShieldCheck className="size-5 text-primary" aria-hidden />
          {t('settings.security')}
        </h2>
        {session && (
          <p className="text-sm">{t('settings.sessionExpires', { at: f.dateTime(session.expiresAt) })}</p>
        )}
        <Alert tone="info">{t('settings.passwordStaged')}</Alert>
        <Button variant="secondary" loading={logout.isPending} onClick={() => logout.mutate()}>
          <LogOut />
          {t('auth.logout')}
        </Button>
      </section>
    </div>
  );
}
