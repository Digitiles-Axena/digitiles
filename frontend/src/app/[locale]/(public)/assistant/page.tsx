'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useMutation } from '@tanstack/react-query';
import { Send } from 'lucide-react';
import type { AiAnswer } from '@/contracts';
import { aiService } from '@/services/content';
import { useFormat } from '@/hooks/use-format';
import { Link } from '@/i18n/navigation';
import { PageHeader } from '@/components/domain/blocks';
import { ContactMenu } from '@/components/domain/contact-menu';
import { ProductCard } from '@/components/domain/product-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { Alert } from '@/components/ui/feedback';

type Turn = { q: string; a?: AiAnswer; error?: boolean };

export default function AssistantPage() {
  const t = useTranslations();
  const f = useFormat();
  const [q, setQ] = React.useState('');
  const [turns, setTurns] = React.useState<Turn[]>([]);
  const ask = useMutation({
    mutationFn: (question: string) => aiService.ask(question, f.locale),
    onMutate: (question) => setTurns((x) => [...x, { q: question }]),
    onSuccess: (a) => setTurns((x) => x.map((tn, i) => (i === x.length - 1 ? { ...tn, a } : tn))),
    onError: () => setTurns((x) => x.map((tn, i) => (i === x.length - 1 ? { ...tn, error: true } : tn))),
  });
  const submit = (text: string) => {
    const v = text.trim();
    if (!v || ask.isPending) return;
    setQ('');
    ask.mutate(v.slice(0, 500));
  };
  return (
    <div className="container max-w-3xl pb-24 pt-6">
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/ai-assistant.webp" alt="" width={361} height={480} className="h-16 w-auto" />
            {t('ai.title')}
            <Badge tone="primary">{t('ai.beta')}</Badge>
          </span>
        }
        subtitle={t('ai.subtitle')}
        // Phones only: larger screens still have the floating buttons.
        titleAside={<ContactMenu className="shrink-0 md:hidden" />}
        crumbs={[{ label: t('nav.home'), href: '/' }, { label: t('ai.title') }]}
      />
      <Alert tone="info">{t('ai.disclaimer')}</Alert>
      {turns.length === 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {(['q1', 'q2', 'q3'] as const).map((k) => (
            <Button key={k} variant="secondary" size="sm" onClick={() => submit(t(`ai.samples.${k}`))}>
              {t(`ai.samples.${k}`)}
            </Button>
          ))}
        </div>
      )}
      <ol className="mt-4 space-y-4" aria-live="polite">
        {turns.map((tn, i) => (
          <li key={i} className="space-y-2">
            <p className="ml-auto w-fit max-w-[85%] rounded-card bg-primary px-4 py-2 text-base text-primary-fg">
              {tn.q}
            </p>
            {!tn.a && !tn.error && <p className="text-sm text-text-muted">{t('ai.thinking')}</p>}
            {tn.error && (
              <Alert tone="error" title={t('ai.errorTitle')}>
                {t('ai.errorBody')}
              </Alert>
            )}
            {tn.a && (
              <div className="card space-y-3 p-4" data-testid="ai-answer" data-status={tn.a.status}>
                {tn.a.status === 'refused' && <Badge tone="pending">{t('ai.refused')}</Badge>}
                <p className="whitespace-pre-line text-base">{f.tx(tn.a.text)}</p>
                {tn.a.estimate && (
                  <p className="rounded-ctl bg-fill-subtle p-2 text-sm">
                    {t('ai.estimate', {
                      area: f.num(tn.a.estimate.areaSqft),
                      pct: f.num(tn.a.estimate.wastagePct),
                      boxes: f.num(tn.a.estimate.boxes),
                    })}{' '}
                    <Link className="font-semibold text-primary" href="/calculator">
                      {t('ai.openCalc')}
                    </Link>
                  </p>
                )}
                {tn.a.products.length > 0 && (
                  <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
                    {tn.a.products.slice(0, 3).map((p) => (
                      <ProductCard key={p.id} p={p} />
                    ))}
                  </div>
                )}
                {tn.a.citations.length > 0 && (
                  <div>
                    <p className="text-sm font-semibold">{t('ai.sources')}</p>
                    <ol className="list-decimal space-y-0.5 pl-5 text-sm">
                      {tn.a.citations.map((c, j) => (
                        <li key={j}>
                          <Link className="text-primary underline" href={`/marketplace/${c.slug}`}>
                            {c.label}
                          </Link>{' '}
                          <span className="text-text-muted">({t(`ai.chunk.${c.chunk}`)})</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
                <details className="text-xs text-text-muted">
                  <summary className="cursor-pointer">{t('ai.models')}</summary>
                  <ul className="mt-1 space-y-0.5 font-mono">
                    <li>guard: {tn.a.models.guard}</li>
                    <li>embed: {tn.a.models.embed}</li>
                    <li>generate: {tn.a.models.generate}</li>
                  </ul>
                </details>
              </div>
            )}
          </li>
        ))}
      </ol>
      <form
        className="fixed inset-x-0 bottom-16 z-20 border-t border-border bg-card p-3 md:static md:mt-6 md:rounded-card md:border"
        onSubmit={(e) => {
          e.preventDefault();
          submit(q);
        }}
      >
        <div className="container flex items-end gap-2 md:px-0">
          <label htmlFor="ai-q" className="sr-only">
            {t('ai.placeholder')}
          </label>
          <Textarea
            id="ai-q"
            rows={2}
            maxLength={500}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('ai.placeholder')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submit(q);
              }
            }}
          />
          <Button type="submit" size="icon" loading={ask.isPending} aria-label={t('ai.send')}>
            <Send />
          </Button>
        </div>
      </form>
    </div>
  );
}
