'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useMutation } from '@tanstack/react-query';
import { Eye, EyeOff, KeyRound } from 'lucide-react';
import { authService } from '@/services/auth';
import { ApiError } from '@/services/http';
import { useFormat } from '@/hooks/use-format';
import { PageHeader } from '@/components/domain/blocks';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Alert, useToast } from '@/components/ui/feedback';
import { AdminLevelBadge } from '@/components/admin/admin-ui';

/**
 * Own-password change for main and sub admins. Form only: no credential is
 * hardcoded, prefilled, logged or stored in the browser. The backend verifies
 * the current password and hashes the new one; other sessions should be revoked there.
 */
export default function AdminSecurity() {
  const t = useTranslations();
  const f = useFormat();
  const toast = useToast();
  const [form, setForm] = React.useState({ current: '', next: '', confirm: '' });
  const [show, setShow] = React.useState(false);
  const [localError, setLocalError] = React.useState('');
  const change = useMutation({
    mutationFn: () => authService.changePassword(form.current, form.next),
    onSuccess: () => {
      setForm({ current: '', next: '', confirm: '' });
      toast({ tone: 'success', title: t('admin.passwordChanged') });
    },
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (form.next.length < 8) return setLocalError(t('admin.passwordTooShort'));
    if (form.next === form.current) return setLocalError(t('admin.passwordSame'));
    if (form.next !== form.confirm) return setLocalError(t('admin.passwordMismatch'));
    setLocalError('');
    change.mutate();
  };
  const field = (key: keyof typeof form, label: string, autoComplete: string) => (
    <div>
      <Label htmlFor={`pw-${key}`}>{label}</Label>
      <Input
        id={`pw-${key}`}
        type={show ? 'text' : 'password'}
        autoComplete={autoComplete}
        required
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
      />
    </div>
  );
  return (
    <div className="space-y-5">
      <PageHeader title={t('ws.security')} subtitle={t('admin.securitySub')} actions={<AdminLevelBadge />} />
      <form className="card grid max-w-xl gap-4 p-5" onSubmit={submit}>
        <h2 className="flex items-center gap-2 text-lg">
          <KeyRound className="size-5 shrink-0 text-primary" aria-hidden />
          {t('admin.changePassword')}
        </h2>
        {(localError || change.error) && (
          <Alert tone="error">
            {localError ||
              (change.error instanceof ApiError ? f.tx(change.error.text) : t('states.error'))}
          </Alert>
        )}
        {change.isSuccess && <Alert tone="success">{t('admin.passwordChanged')}</Alert>}
        {field('current', t('admin.currentPassword'), 'current-password')}
        {field('next', t('admin.newPassword'), 'new-password')}
        {field('confirm', t('admin.confirmPassword'), 'new-password')}
        <p className="text-sm text-text-muted">{t('admin.passwordHint')}</p>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" loading={change.isPending}>
            {t('admin.changePassword')}
          </Button>
          <Button type="button" variant="secondary" onClick={() => setShow((v) => !v)} aria-pressed={show}>
            {show ? <EyeOff /> : <Eye />}
            {show ? t('admin.hidePassword') : t('admin.showPassword')}
          </Button>
        </div>
      </form>
    </div>
  );
}
