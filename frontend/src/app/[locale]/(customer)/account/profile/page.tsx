'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { meService } from '@/services/auth';
import { useSession } from '@/hooks/use-session';
import { useFormat } from '@/hooks/use-format';
import { usePrefs } from '@/components/providers';
import { Link } from '@/i18n/navigation';
import { PageHeader, KeyValue } from '@/components/domain/blocks';
import { StatusChip } from '@/components/domain/status';
import { Button } from '@/components/ui/button';
import { Input, Select, Label } from '@/components/ui/input';
import { Switch } from '@/components/ui/checkbox';
import { useToast } from '@/components/ui/feedback';
import { DISTRICTS } from '@/lib/geo';

export default function ProfilePage() {
  const t = useTranslations();
  const f = useFormat();
  const toast = useToast();
  const qc = useQueryClient();
  const { session } = useSession();
  const prefs = usePrefs();
  const [name, setName] = React.useState(session?.user.name ?? '');
  const [district, setDistrict] = React.useState('');
  const save = useMutation({
    mutationFn: () => meService.updateProfile({ name, district }),
    onSuccess: () => {
      void qc.invalidateQueries();
      toast({ tone: 'success', title: t('toast.saved') });
    },
  });
  if (!session) return null;
  return (
    <div className="space-y-6">
      <PageHeader title={t('profile.title')} />
      <form
        className="card grid gap-4 p-5 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim().length >= 2) save.mutate();
        }}
      >
        <div>
          <Label htmlFor="p-name">{t('form.name')}</Label>
          <Input id="p-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </div>
        <div>
          <Label htmlFor="p-d">{t('form.district')}</Label>
          <Select id="p-d" value={district} onChange={(e) => setDistrict(e.target.value)}>
            <option value="">{t('form.choose')}</option>
            {DISTRICTS.map((d) => (
              <option key={d.id} value={d.id}>
                {d[f.locale]}
              </option>
            ))}
          </Select>
        </div>
        <KeyValue
          className="sm:col-span-2"
          rows={[
            [t('form.email'), session.user.email ?? '—'],
            [t('form.mobile'), session.user.phone ?? '—'],
          ]}
        />
        <Button type="submit" loading={save.isPending} className="sm:w-fit">
          {t('actions.save')}
        </Button>
      </form>
      <section className="card space-y-3 p-5">
        <h2 className="text-lg">{t('profile.prefs')}</h2>
        <label className="flex items-center justify-between gap-3">
          <span>{t('profile.latinDigits')}</span>
          <Switch checked={prefs.latinDigits} onCheckedChange={prefs.setLatinDigits} />
        </label>
        <label className="flex items-center justify-between gap-3">
          <span>{t('profile.dark')}</span>
          <Switch
            checked={prefs.theme === 'dark'}
            onCheckedChange={(c) => prefs.setTheme(c ? 'dark' : 'light')}
          />
        </label>
      </section>
      <section className="card p-5">
        <h2 className="mb-3 text-lg">{t('profile.roles')}</h2>
        <ul className="space-y-2">
          {session.roles.map((r) => (
            <li key={r.role} className="flex items-center justify-between">
              <span>
                {t(`workspace.${r.role}`)}
                {r.subtype ? ` • ${r.subtype}` : ''}
              </span>
              <StatusChip status={r.status} />
            </li>
          ))}
        </ul>
        <Button asChild variant="secondary" className="mt-4">
          <Link href="/apply-role">{t('profile.addRole')}</Link>
        </Button>
      </section>
    </div>
  );
}
