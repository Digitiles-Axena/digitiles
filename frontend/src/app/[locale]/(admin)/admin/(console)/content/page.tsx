'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Eye, EyeOff } from 'lucide-react';
import type { HomepageConfig } from '@/contracts';
import { adminService } from '@/services/admin';
import { ApiError } from '@/services/http';
import { useFormat } from '@/hooks/use-format';
import { PageHeader } from '@/components/domain/blocks';
import { Query } from '@/components/domain/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Alert, useToast } from '@/components/ui/feedback';
import { plain } from '@/lib/utils';

/** Homepage manager: reorder, hide/show and retitle the 20 homepage sections. */
export default function ContentAdmin() {
  const t = useTranslations();
  const f = useFormat();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin-homepage'], queryFn: adminService.homepage });
  const [draft, setDraft] = React.useState<HomepageConfig | null>(null);
  React.useEffect(() => {
    if (q.data && !draft) setDraft(structuredClone(q.data));
  }, [q.data, draft]);
  const save = useMutation({
    mutationFn: () =>
      adminService.saveHomepage({
        ...draft!,
        sections: draft!.sections.map((s) => ({
          ...s,
          title: { bn: plain(s.title.bn), en: plain(s.title.en) },
        })),
      }),
    onSuccess: (d) => {
      setDraft(structuredClone(d));
      void qc.invalidateQueries();
      toast({ tone: 'success', title: t('toast.saved') });
    },
  });
  const sorted = draft ? [...draft.sections].sort((a, b) => a.order - b.order) : [];
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= sorted.length) return;
    const next = sorted.map((s) => ({ ...s }));
    [next[i].order, next[j].order] = [next[j].order, next[i].order];
    setDraft({ ...draft!, sections: next });
  };
  const patch = (id: string, p: Partial<HomepageConfig['sections'][number]>) =>
    setDraft({ ...draft!, sections: draft!.sections.map((s) => (s.id === id ? { ...s, ...p } : s)) });
  return (
    <Query q={q}>
      {() =>
        !draft ? null : (
          <div className="space-y-4">
            <PageHeader
              title={t('ws.content')}
              subtitle={t('admin.contentSub')}
              actions={
                <>
                  <Button variant="secondary" onClick={() => setDraft(structuredClone(q.data!))}>
                    {t('actions.reset')}
                  </Button>
                  <Button loading={save.isPending} onClick={() => save.mutate()}>
                    {t('actions.save')}
                  </Button>
                </>
              }
            />
            {save.isError && (
              <Alert tone="error">
                {save.error instanceof ApiError ? f.tx(save.error.text) : t('states.error')}
              </Alert>
            )}
            <ol className="space-y-2" data-testid="homepage-sections">
              {sorted.map((s, i) => (
                <li
                  key={s.id}
                  className={`card flex flex-wrap items-center gap-2 p-3 ${s.visible ? '' : 'opacity-60'}`}
                >
                  <span className="w-8 text-center font-mono text-sm text-text-muted">{f.num(i + 1)}</span>
                  <span className="w-32 font-mono text-xs text-text-muted">{s.key}</span>
                  <Input
                    aria-label={t('admin.titleBn', { key: s.key })}
                    lang="bn"
                    className="min-w-[160px] flex-1"
                    value={s.title.bn}
                    onChange={(e) => patch(s.id, { title: { ...s.title, bn: e.target.value } })}
                  />
                  <Input
                    aria-label={t('admin.titleEn', { key: s.key })}
                    lang="en"
                    className="min-w-[160px] flex-1"
                    value={s.title.en}
                    onChange={(e) => patch(s.id, { title: { ...s.title, en: e.target.value } })}
                  />
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={t('admin.moveUp')}
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={t('admin.moveDown')}
                    disabled={i === sorted.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDown />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-pressed={s.visible}
                    aria-label={s.visible ? t('admin.hide') : t('admin.show')}
                    onClick={() => patch(s.id, { visible: !s.visible })}
                  >
                    {s.visible ? <Eye /> : <EyeOff />}
                  </Button>
                </li>
              ))}
            </ol>
            <section className="card p-5">
              <h2 className="mb-2 text-lg">{t('admin.marketStats')}</h2>
              <p className="mb-3 text-sm text-text-muted">{t('admin.marketStatsNote')}</p>
              <ul className="space-y-1 text-sm">
                {draft.stats.map((s) => (
                  <li key={s.id}>
                    {f.num(s.value)}
                    {s.suffix} — {f.tx(s.label)}{' '}
                    <span className="text-text-muted">
                      ({s.source}, {s.date})
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )
      }
    </Query>
  );
}
