'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { partnerService } from '@/services/partner';
import { ApiError } from '@/services/http';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader, KeyValue } from '@/components/domain/blocks';
import { Query } from '@/components/domain/states';
import { StatusChip } from '@/components/domain/status';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Alert, useToast } from '@/components/ui/feedback';
import { districtName } from '@/lib/geo';
import { plain } from '@/lib/utils';

export default function PartnerProfile() {
  const t = useTranslations();
  const f = useFormat();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['partner-me'], queryFn: partnerService.me });
  const [about, setAbout] = React.useState<{ bn: string; en: string } | null>(null);
  const [area, setArea] = React.useState<string | null>(null);
  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => partnerService.updateProfile(body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['partner-me'] });
      toast({ tone: 'success', title: t('toast.saved') });
    },
  });
  return (
    <Query q={q}>
      {({ partner: p, membership, application }) =>
        !p ? null : (
          <div className="max-w-3xl space-y-6">
            <PageHeader
              title={t('ws.profile')}
              subtitle={p.name}
              actions={
                <>
                  <StatusChip status={membership?.status ?? 'pending'} />
                  <Button asChild variant="secondary">
                    <Link href={`/dealers/${p.slug}`}>{t('partner.viewPublic')}</Link>
                  </Button>
                </>
              }
            />
            {save.isError && (
              <Alert tone="error">
                {save.error instanceof ApiError ? f.tx(save.error.text) : t('states.error')}
              </Alert>
            )}
            <section className="card p-5">
              <h2 className="mb-2 text-lg">{t('partner.verification')}</h2>
              <KeyValue
                rows={[
                  [t('partner.type'), t(`partnerType.${p.type}`)],
                  [t('common.status'), <StatusChip key="s" status={p.verification} />],
                  [t('partner.joined'), f.date(p.joinedAt)],
                  [t('apply.documents'), f.num(application?.documents.length ?? 0)],
                ]}
              />
              <p className="mt-2 text-sm text-text-muted">{t('partner.verificationNote')}</p>
            </section>
            <form
              className="card grid gap-4 p-5"
              onSubmit={(e) => {
                e.preventDefault();
                save.mutate({
                  about: about ? { bn: plain(about.bn), en: plain(about.en) } : p.about,
                  area: area ?? p.area,
                });
              }}
            >
              <h2 className="text-lg">{t('partner.businessInfo')}</h2>
              <div>
                <Label htmlFor="pp-area">{t('form.area')}</Label>
                <Input id="pp-area" value={area ?? p.area} onChange={(e) => setArea(e.target.value)} />
                <p className="mt-1 text-sm text-text-muted">{districtName(p.district, f.locale)}</p>
              </div>
              <div>
                <Label htmlFor="pp-bn">{t('partner.aboutBn')}</Label>
                <Textarea
                  id="pp-bn"
                  lang="bn"
                  rows={3}
                  value={(about ?? p.about).bn}
                  onChange={(e) => setAbout({ ...(about ?? p.about), bn: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="pp-en">{t('partner.aboutEn')}</Label>
                <Textarea
                  id="pp-en"
                  lang="en"
                  rows={3}
                  value={(about ?? p.about).en}
                  onChange={(e) => setAbout({ ...(about ?? p.about), en: e.target.value })}
                />
              </div>
              <Button type="submit" loading={save.isPending} className="w-fit">
                {t('actions.save')}
              </Button>
            </form>
            <section className="card p-5">
              <h2 className="mb-2 text-lg">{t('storefront.branches')}</h2>
              {p.branches.length === 0 ? (
                <p className="text-sm text-text-muted">{t('states.empty')}</p>
              ) : (
                <ul className="space-y-1 text-base">
                  {p.branches.map((b) => (
                    <li key={b.id}>
                      {b.name} — {b.area}, {districtName(b.district, f.locale)}
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-sm text-text-muted">{t('partner.branchNote')}</p>
            </section>
          </div>
        )
      }
    </Query>
  );
}
