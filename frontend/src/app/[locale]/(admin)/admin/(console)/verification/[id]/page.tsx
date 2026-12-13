'use client';
import * as React from 'react';
import { use } from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, ShieldAlert } from 'lucide-react';
import { decisionSchema } from '@/contracts/forms';
import { adminService } from '@/services/admin';
import { ApiError } from '@/services/http';
import { useFormat } from '@/hooks/use-format';
import { PageHeader, KeyValue } from '@/components/domain/blocks';
import { Query } from '@/components/domain/states';
import { StatusChip } from '@/components/domain/status';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label, Textarea } from '@/components/ui/input';
import { Alert } from '@/components/ui/feedback';
import { Badge } from '@/components/ui/badge';

const CHECKLIST = ['identity', 'documents', 'business', 'policy'] as const;

export default function ApplicationReview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin-app', id], queryFn: () => adminService.application(id) });
  const [checks, setChecks] = React.useState<string[]>([]);
  const [reason, setReason] = React.useState('');
  const [err, setErr] = React.useState<string | null>(null);
  const decide = useMutation({
    mutationFn: (d: 'approved' | 'needs_info' | 'rejected') => adminService.decide(id, d, reason, checks),
    onSuccess: () => {
      setReason('');
      void qc.invalidateQueries();
    },
  });
  const doc = useMutation({
    mutationFn: adminService.documentUrl,
    onSuccess: (r) => window.open(r.url, '_blank', 'noopener,noreferrer'),
  });
  const go = (d: 'approved' | 'needs_info' | 'rejected') => {
    const p = decisionSchema.safeParse({ decision: d, reason });
    if (!p.success) return setErr(p.error.issues[0].message);
    if (d === 'approved' && checks.length < CHECKLIST.length) return setErr('admin.checklistRequired');
    setErr(null);
    decide.mutate(d);
  };
  return (
    <Query q={q}>
      {(a) => {
        const open = a.status === 'pending' || a.status === 'needs_info';
        return (
          <div className="space-y-6">
            <PageHeader
              title={a.applicantName}
              subtitle={`${t(`workspace.${a.role}`)} • ${a.subtype} • ${t(`admin.kind.${a.kind}`)}`}
              crumbs={[
                { label: t('ws.verification'), href: '/admin/verification' },
                { label: a.applicantName },
              ]}
              actions={<StatusChip status={a.status} />}
            />
            {decide.isSuccess && <Alert tone="success">{t('admin.decisionSaved')}</Alert>}
            {decide.isError && (
              <Alert tone="error">
                {decide.error instanceof ApiError ? f.tx(decide.error.text) : t('states.error')}
              </Alert>
            )}
            <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
              <div className="space-y-4">
                <section className="card p-5">
                  <h2 className="mb-2 text-md font-bold">{t('admin.profileData')}</h2>
                  <KeyValue rows={Object.entries(a.profile).map(([k, v]) => [k, v])} />
                </section>
                <section className="card p-5">
                  <h2 className="mb-2 text-md font-bold">{t('apply.documents')}</h2>
                  <ul className="space-y-2">
                    {a.documents.map((d) => (
                      <li
                        key={d.id}
                        className="flex flex-wrap items-center gap-2 rounded-ctl border border-border p-3 text-sm"
                      >
                        <FileText className="size-4 text-primary" aria-hidden />
                        <span className="flex-1">
                          {d.name}{' '}
                          <span className="text-text-muted">
                            ({t(`admin.docKind.${d.kind}`)} • {f.num(d.sizeKb)} KB)
                          </span>
                        </span>
                        <Badge
                          tone={
                            d.scan === 'clean' ? 'verified' : d.scan === 'pending' ? 'pending' : 'rejected'
                          }
                        >
                          {t(`admin.scan.${d.scan}`)}
                        </Badge>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={d.scan !== 'clean'}
                          loading={doc.isPending && doc.variables === d.id}
                          onClick={() => doc.mutate(d.id)}
                        >
                          {t('admin.openDoc')}
                        </Button>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 flex items-center gap-1 text-xs text-text-muted">
                    <ShieldAlert className="size-3.5" aria-hidden />
                    {t('admin.signedUrlNote')}
                  </p>
                </section>
                <section className="card p-5">
                  <h2 className="mb-2 text-md font-bold">{t('admin.history')}</h2>
                  {a.decisions.length === 0 ? (
                    <p className="text-sm text-text-muted">{t('states.empty')}</p>
                  ) : (
                    <ul className="space-y-1 text-sm">
                      {a.decisions.map((d, i) => (
                        <li key={i}>
                          <StatusChip status={d.status} /> {d.by} • {f.dateTime(d.at)} — {d.reason}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
              {open && (
                <aside className="card h-fit space-y-4 p-5 lg:sticky lg:top-24" data-testid="decision-panel">
                  <fieldset>
                    <legend className="mb-2 text-md font-bold">{t('admin.checklist')}</legend>
                    {CHECKLIST.map((c) => (
                      <label key={c} className="flex items-start gap-2 py-1 text-base">
                        <Checkbox
                          checked={checks.includes(c)}
                          onCheckedChange={(v) =>
                            setChecks((x) => (v ? [...x, c] : x.filter((y) => y !== c)))
                          }
                        />
                        <span>{t(`admin.check.${c}`)}</span>
                      </label>
                    ))}
                  </fieldset>
                  <div>
                    <Label htmlFor="d-reason">{t('admin.reason')}</Label>
                    <Textarea
                      id="d-reason"
                      rows={3}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                    />
                  </div>
                  {err && (
                    <p role="alert" className="text-sm text-danger">
                      {t(err as 'validation.required')}
                    </p>
                  )}
                  <div className="grid gap-2">
                    <Button
                      onClick={() => go('approved')}
                      loading={decide.isPending && decide.variables === 'approved'}
                    >
                      {t('admin.approve')}
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => go('needs_info')}
                      loading={decide.isPending && decide.variables === 'needs_info'}
                    >
                      {t('admin.needsInfo')}
                    </Button>
                    <Button
                      variant="danger"
                      onClick={() => go('rejected')}
                      loading={decide.isPending && decide.variables === 'rejected'}
                    >
                      {t('admin.reject')}
                    </Button>
                  </div>
                  <p className="text-xs text-text-muted">{t('admin.auditNote')}</p>
                </aside>
              )}
            </div>
          </div>
        );
      }}
    </Query>
  );
}
