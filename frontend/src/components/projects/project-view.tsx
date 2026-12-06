'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Send } from 'lucide-react';
import { projectService } from '@/services/commerce';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader } from '@/components/domain/blocks';
import { Query, EmptyState } from '@/components/domain/states';
import { StatusChip } from '@/components/domain/status';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { plain } from '@/lib/utils';

export function ProjectList({ base }: { base: string }) {
  const t = useTranslations();
  const f = useFormat();
  const q = useQuery({ queryKey: ['projects'], queryFn: projectService.list });
  return (
    <div>
      <PageHeader title={t('project.title')} subtitle={t('project.subtitle')} />
      <Query q={q} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title={t('project.empty')} />}>
        {(d) => (
          <ul className="grid gap-3 md:grid-cols-2">
            {d.items.map((p) => (
              <li key={p.id}>
                <Link href={`${base}/${p.id}`} className="card block p-4 hover:border-primary">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold">{p.title}</p>
                    <StatusChip status={p.status} />
                  </div>
                  <p className="text-sm text-text-muted">
                    {p.location} • {p.customerName} / {p.professionalName}
                  </p>
                  <div
                    className="mt-3 h-2 overflow-hidden rounded-full bg-fill-subtle"
                    role="progressbar"
                    aria-valuenow={p.progress}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={t('project.progress')}
                  >
                    <div className="h-full bg-success" style={{ width: `${p.progress}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-text-muted">
                    {t('project.progressPct', { n: f.num(p.progress) })} • {f.date(p.updatedAt)}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Query>
    </div>
  );
}

export function ProjectDetail({
  id,
  base,
  canEditMilestones,
}: {
  id: string;
  base: string;
  canEditMilestones: boolean;
}) {
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['project', id], queryFn: () => projectService.get(id) });
  const [msg, setMsg] = React.useState('');
  const send = useMutation({
    mutationFn: () => projectService.message(id, plain(msg)),
    onSuccess: (p) => {
      setMsg('');
      qc.setQueryData(['project', id], p);
    },
  });
  const ms = useMutation({
    mutationFn: (v: { mid: string; done: boolean }) => projectService.milestone(id, v.mid, v.done),
    onSuccess: (p) => qc.setQueryData(['project', id], p),
  });
  return (
    <Query q={q}>
      {(p) => (
        <div className="space-y-6">
          <PageHeader
            title={p.title}
            subtitle={`${p.location} • ${p.rooms.join(', ')}`}
            crumbs={[{ label: t('project.title'), href: base }, { label: p.title }]}
            actions={<StatusChip status={p.status} />}
          />
          <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
            <section className="card flex min-h-[420px] flex-col p-4">
              <h2 className="mb-3 text-lg">{t('project.messages')}</h2>
              <ol className="flex-1 space-y-3 overflow-y-auto" aria-live="polite">
                {p.messages.map((m) => (
                  <li
                    key={m.id}
                    className={`max-w-[85%] rounded-card p-3 text-base ${m.from === 'customer' ? 'ml-auto bg-primary-tint' : 'bg-fill-subtle'}`}
                  >
                    <p className="text-xs font-semibold text-text-muted">
                      {m.author} • {f.dateTime(m.at)}
                    </p>
                    <p className="whitespace-pre-line">{m.body}</p>
                  </li>
                ))}
              </ol>
              <form
                className="mt-3 flex items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (msg.trim()) send.mutate();
                }}
              >
                <label htmlFor="pm" className="sr-only">
                  {t('project.write')}
                </label>
                <Textarea
                  id="pm"
                  rows={2}
                  maxLength={2000}
                  value={msg}
                  onChange={(e) => setMsg(e.target.value)}
                  placeholder={t('project.write')}
                />
                <Button type="submit" size="icon" aria-label={t('ai.send')} loading={send.isPending}>
                  <Send />
                </Button>
              </form>
            </section>
            <aside className="space-y-4">
              <div className="card p-4">
                <h2 className="mb-2 text-md font-bold">{t('project.milestones')}</h2>
                <ul className="space-y-2">
                  {p.milestones.map((m) => (
                    <li key={m.id}>
                      <label className="flex items-center gap-2 text-base">
                        <Checkbox
                          checked={m.done}
                          disabled={!canEditMilestones || ms.isPending}
                          onCheckedChange={(c) => ms.mutate({ mid: m.id, done: c === true })}
                        />
                        <span className={m.done ? 'text-text-muted line-through' : ''}>{f.tx(m.title)}</span>
                        <span className="ml-auto text-xs text-text-muted">{f.date(m.due)}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="card p-4 text-sm">
                <h2 className="mb-2 text-md font-bold">{t('project.files')}</h2>
                {p.files.length === 0 ? (
                  <p className="text-text-muted">{t('states.empty')}</p>
                ) : (
                  <ul className="space-y-1">
                    {p.files.map((x) => (
                      <li key={x.id}>
                        {x.name} ({f.num(x.sizeKb)} KB)
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="card p-4 text-sm">
                <h2 className="mb-2 text-md font-bold">{t('project.linked')}</h2>
                <p>
                  {t('project.linkedCounts', {
                    rfqs: f.num(p.linked.rfqIds.length),
                    orders: f.num(p.linked.orderIds.length),
                    calcs: f.num(p.linked.calcIds.length),
                  })}
                </p>
              </div>
            </aside>
          </div>
        </div>
      )}
    </Query>
  );
}
