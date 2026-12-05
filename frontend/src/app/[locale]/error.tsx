'use client';
import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { reportError } from '@/lib/error-reporting';
import { Button } from '@/components/ui/button';

export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations();
  useEffect(() => {
    reportError(error, { digest: error.digest ?? '' });
  }, [error]);
  return (
    <main
      id="main"
      className="container flex min-h-[50vh] flex-col items-center justify-center py-16 text-center"
    >
      <h1 className="text-xl">{t('states.errorTitle')}</h1>
      <p className="mt-1 text-text-muted">{t('states.error')}</p>
      <Button className="mt-6" onClick={reset}>
        {t('actions.retry')}
      </Button>
    </main>
  );
}
