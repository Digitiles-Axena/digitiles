'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { proService } from '@/services/professional';
import { ApiError } from '@/services/http';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader } from '@/components/domain/blocks';
import { Query } from '@/components/domain/states';
import { StatusChip } from '@/components/domain/status';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Alert, useToast } from '@/components/ui/feedback';
import { DISTRICTS } from '@/lib/geo';
import { plain } from '@/lib/utils';

export default function ProProfile() {
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['pro-me'], queryFn: proService.me });
  const [draft, setDraft] = React.useState<{
    bioBn: string;
    bioEn: string;
    skills: string;
    areas: string[];
    days: number[];
  } | null>(null);
  const p = q.data?.professional;
  React.useEffect(() => {
    if (p && !draft)
      setDraft({
        bioBn: p.bio.bn,
        bioEn: p.bio.en,
        skills: p.skills.join(', '),
        areas: p.serviceAreas,
        days: p.availability,
      });
  }, [p, draft]);
  const save = useMutation({
    mutationFn: () =>
      proService.updateProfile({
        bio: { bn: plain(draft!.bioBn), en: plain(draft!.bioEn) },
        skills: draft!.skills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        serviceAreas: draft!.areas,
        availability: draft!.days,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['pro-me'] });
      toast({ tone: 'success', title: t('toast.saved') });
    },
  });
  return (
    <Query q={q}>
      {({ professional: pro, membership }) =>
        !pro || !draft ? null : (
          <div className="max-w-3xl space-y-6">
            <PageHeader
              title={t('ws.profile')}
              subtitle={`${pro.name} • ${t(`profession.${pro.profession}`)}`}
              actions={
                <>
                  <StatusChip status={membership?.status ?? 'pending'} />
                  <Button asChild variant="secondary">
                    <Link href={`/professionals/${pro.slug}`}>{t('partner.viewPublic')}</Link>
                  </Button>
                </>
              }
            />
            {save.isError && (
              <Alert tone="error">
                {save.error instanceof ApiError ? f.tx(save.error.text) : t('states.error')}
              </Alert>
            )}
            <form
              className="card grid gap-4 p-5"
              onSubmit={(e) => {
                e.preventDefault();
                save.mutate();
              }}
            >
              <div>
                <Label htmlFor="pr-bn">{t('pro.bioBn')}</Label>
                <Textarea
                  id="pr-bn"
                  lang="bn"
                  rows={3}
                  value={draft.bioBn}
                  onChange={(e) => setDraft({ ...draft, bioBn: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="pr-en">{t('pro.bioEn')}</Label>
                <Textarea
                  id="pr-en"
                  lang="en"
                  rows={3}
                  value={draft.bioEn}
                  onChange={(e) => setDraft({ ...draft, bioEn: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="pr-skills">{t('pro.skills')}</Label>
                <Input
                  id="pr-skills"
                  value={draft.skills}
                  onChange={(e) => setDraft({ ...draft, skills: e.target.value })}
                />
              </div>
              <fieldset>
                <legend className="mb-1 text-sm font-semibold">{t('pro.serviceAreas')}</legend>
                <div className="grid grid-cols-2 gap-1 sm:grid-cols-4">
                  {DISTRICTS.map((d) => (
                    <label key={d.id} className="flex items-center gap-2 text-base">
                      <Checkbox
                        checked={draft.areas.includes(d.id)}
                        onCheckedChange={(c) =>
                          setDraft({
                            ...draft,
                            areas: c ? [...draft.areas, d.id] : draft.areas.filter((x) => x !== d.id),
                          })
                        }
                      />
                      {d[f.locale]}
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className="mb-1 text-sm font-semibold">{t('pro.availability')}</legend>
                <div className="flex flex-wrap gap-3">
                  {[0, 1, 2, 3, 4, 5, 6].map((d) => (
                    <label key={d} className="flex items-center gap-2 text-base">
                      <Checkbox
                        checked={draft.days.includes(d)}
                        onCheckedChange={(c) =>
                          setDraft({
                            ...draft,
                            days: c ? [...draft.days, d].sort() : draft.days.filter((x) => x !== d),
                          })
                        }
                      />
                      {t(`days.${d}` as 'days.0')}
                    </label>
                  ))}
                </div>
              </fieldset>
              <Button type="submit" loading={save.isPending} className="w-fit">
                {t('actions.save')}
              </Button>
            </form>
          </div>
        )
      }
    </Query>
  );
}
