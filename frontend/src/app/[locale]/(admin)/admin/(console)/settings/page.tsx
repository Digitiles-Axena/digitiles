'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SystemConfig } from '@/contracts';
import { adminService } from '@/services/admin';
import { ApiError } from '@/services/http';
import { useFormat } from '@/hooks/use-format';
import { PageHeader } from '@/components/domain/blocks';
import { Query } from '@/components/domain/states';
import { Button } from '@/components/ui/button';
import { Checkbox, Switch } from '@/components/ui/checkbox';
import { Input, Label, Select } from '@/components/ui/input';
import { Alert, useToast } from '@/components/ui/feedback';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ADMIN_PERMISSIONS } from '@/domain/admin-permissions';
import { AdminLevelBadge, PermissionGate, useAdminAccess } from '@/components/admin/admin-ui';

const NUMS = [
  'rfqExpiryDays',
  'quotationValidityDays',
  'issueWindowDays',
  'moderationSlaHours',
  'maxUploadMb',
] as const;
const PERMS = ADMIN_PERMISSIONS;

export default function AdminSettings() {
  const t = useTranslations();
  const access = useAdminAccess();
  const f = useFormat();
  const toast = useToast();
  const qc = useQueryClient();
  const cfg = useQuery({
    queryKey: ['admin-config'],
    queryFn: adminService.config,
    enabled: access.can('config.edit'),
  });
  // Sub-admin + policy data is main-admin only: never even fetched for a sub-admin.
  const subs = useQuery({
    queryKey: ['admin-subs'],
    queryFn: adminService.subAdmins,
    enabled: access.isMain,
  });
  const [draft, setDraft] = React.useState<SystemConfig | null>(null);
  React.useEffect(() => {
    if (cfg.data && !draft) setDraft(cfg.data);
  }, [cfg.data, draft]);
  const saveCfg = useMutation({
    mutationFn: () => adminService.saveConfig(draft!),
    onSuccess: (d) => {
      setDraft(d);
      toast({ tone: 'success', title: t('toast.saved') });
    },
  });
  const [n, setN] = React.useState({ name: '', email: '', policy: '' });
  const addSub = useMutation({
    mutationFn: () => adminService.addSubAdmin(n),
    onSuccess: () => {
      setN({ name: '', email: '', policy: '' });
      void qc.invalidateQueries({ queryKey: ['admin-subs'] });
    },
  });
  const updSub = useMutation({
    mutationFn: (v: { id: string; active?: boolean; policy?: string }) =>
      adminService.updateSubAdmin(v.id, v),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-subs'] }),
  });
  const savePolicy = useMutation({
    mutationFn: (v: { id: string; permissions: string[] }) => adminService.savePolicy(v.id, v.permissions),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-subs'] }),
  });
  const err = saveCfg.error ?? addSub.error ?? updSub.error ?? savePolicy.error;
  return (
    <PermissionGate anyOf={['config.edit']}>
    <div className="space-y-4">
      <PageHeader
        title={t('ws.settings')}
        subtitle={access.isMain ? t('admin.settingsMainSub') : undefined}
        actions={<AdminLevelBadge />}
      />
      {err && <Alert tone="error">{err instanceof ApiError ? f.tx(err.text) : t('states.error')}</Alert>}
      <Tabs defaultValue="config">
        <TabsList>
          {access.can('config.edit') && (
            <TabsTrigger hasPanel value="config">
              {t('admin.config')}
            </TabsTrigger>
          )}
          {access.isMain && (
            <>
              <TabsTrigger hasPanel value="subs">
                {t('admin.subAdmins')}
              </TabsTrigger>
              <TabsTrigger hasPanel value="policies">
                {t('admin.policies')}
              </TabsTrigger>
            </>
          )}
        </TabsList>
        <TabsContent value="config">
          <Query q={cfg}>
            {() =>
              !draft ? null : (
                <form
                  className="card grid max-w-3xl gap-4 p-5 sm:grid-cols-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveCfg.mutate();
                  }}
                >
                  {NUMS.map((k) => (
                    <div key={k}>
                      <Label htmlFor={`cfg-${k}`}>{t(`admin.cfg.${k}`)}</Label>
                      <Input
                        id={`cfg-${k}`}
                        type="number"
                        min={1}
                        value={draft[k]}
                        onChange={(e) => setDraft({ ...draft, [k]: Number(e.target.value) })}
                      />
                    </div>
                  ))}
                  {Object.entries(draft.wastageDefaults).map(([p, [lo, hi]]) => (
                    <div key={p}>
                      <Label htmlFor={`w-${p}`}>
                        {t('admin.cfg.wastage', {
                          pattern: t(`calc.pattern.${p}` as 'calc.pattern.straight'),
                        })}
                      </Label>
                      <div className="flex gap-2">
                        <Input
                          id={`w-${p}`}
                          type="number"
                          aria-label={t('admin.cfg.min')}
                          value={lo}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              wastageDefaults: {
                                ...draft.wastageDefaults,
                                [p]: [Number(e.target.value), hi],
                              },
                            })
                          }
                        />
                        <Input
                          type="number"
                          aria-label={t('admin.cfg.max')}
                          value={hi}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              wastageDefaults: {
                                ...draft.wastageDefaults,
                                [p]: [lo, Number(e.target.value)],
                              },
                            })
                          }
                        />
                      </div>
                    </div>
                  ))}
                  <label className="flex items-center justify-between gap-2 sm:col-span-2">
                    <span>{t('admin.cfg.mfa')}</span>
                    <Switch
                      checked={draft.mfaRequiredForAdmins}
                      onCheckedChange={(c) => setDraft({ ...draft, mfaRequiredForAdmins: c })}
                    />
                  </label>
                  <Button type="submit" loading={saveCfg.isPending} className="w-fit">
                    {t('actions.save')}
                  </Button>
                </form>
              )
            }
          </Query>
        </TabsContent>
        <TabsContent value="subs">
          <Query q={subs}>
            {(d) => (
              <div className="max-w-3xl space-y-4">
                <ul className="space-y-2">
                  {d.items.map((s) => (
                    <li key={s.id} className="card flex flex-wrap items-center gap-2 p-3">
                      <span className="flex-1">
                        <span className="font-semibold">{s.name}</span>{' '}
                        <span className="text-sm text-text-muted">{s.email}</span>
                      </span>
                      <Select
                        aria-label={t('admin.policy')}
                        className="w-auto"
                        value={s.policy}
                        onChange={(e) => updSub.mutate({ id: s.id, policy: e.target.value })}
                      >
                        {d.policies.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </Select>
                      <label className="flex items-center gap-2 text-sm">
                        {t('pro.active')}
                        <Switch
                          checked={s.active}
                          onCheckedChange={(c) => updSub.mutate({ id: s.id, active: c })}
                        />
                      </label>
                    </li>
                  ))}
                </ul>
                <form
                  className="card grid gap-2 p-4 sm:grid-cols-4 sm:items-end"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (n.name && /@/.test(n.email) && n.policy) addSub.mutate();
                  }}
                >
                  <div>
                    <Label htmlFor="sa-n">{t('form.name')}</Label>
                    <Input id="sa-n" value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} />
                  </div>
                  <div>
                    <Label htmlFor="sa-e">{t('form.email')}</Label>
                    <Input
                      id="sa-e"
                      type="email"
                      value={n.email}
                      onChange={(e) => setN({ ...n, email: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label htmlFor="sa-p">{t('admin.policy')}</Label>
                    <Select
                      id="sa-p"
                      value={n.policy}
                      onChange={(e) => setN({ ...n, policy: e.target.value })}
                    >
                      <option value="">{t('form.choose')}</option>
                      {d.policies.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <Button type="submit" loading={addSub.isPending}>
                    {t('actions.add')}
                  </Button>
                </form>
              </div>
            )}
          </Query>
        </TabsContent>
        <TabsContent value="policies">
          <p className="mb-3 text-sm text-text-muted">{t('admin.policyNote')}</p>
          <Query q={subs}>
            {(d) => (
              <div className="grid gap-4 lg:grid-cols-2">
                {d.policies.map((p) => (
                  <section key={p.id} className="card p-4">
                    <h2 className="mb-2 font-bold">{p.name}</h2>
                    <ul className="grid gap-2 sm:grid-cols-2">
                      {PERMS.map((perm) => (
                        <li key={perm}>
                          <label className="flex items-center gap-2 text-sm">
                            <Checkbox
                              checked={p.permissions.includes(perm)}
                              onCheckedChange={(c) =>
                                savePolicy.mutate({
                                  id: p.id,
                                  permissions: c
                                    ? [...p.permissions, perm]
                                    : p.permissions.filter((x) => x !== perm),
                                })
                              }
                            />
                            <span>
                              <span className="block text-sm">{t(`admin.perm.${perm}` as 'admin.perm.users.read')}</span>
                              <span className="block font-mono text-2xs text-text-muted">{perm}</span>
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </Query>
        </TabsContent>
      </Tabs>
    </div>
    </PermissionGate>
  );
}
