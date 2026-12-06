'use client';
import { Suspense } from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Clock } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { AuthCard, safeNext } from '@/components/auth/shared';
import { Button } from '@/components/ui/button';

function Expired() {
  const t = useTranslations();
  const next = safeNext(useSearchParams().get('next'), '/');
  return (
    <AuthCard
      title={
        <span className="flex items-center gap-2">
          <Clock className="size-6 text-primary" aria-hidden />
          {t('auth.expiredTitle')}
        </span>
      }
      subtitle={t('auth.expiredBody')}
    >
      <Button asChild block size="lg">
        <Link href={`/login?next=${encodeURIComponent(next)}`}>{t('auth.loginAgain')}</Link>
      </Button>
      <Button asChild block variant="ghost" className="mt-2">
        <Link href="/">{t('nav.home')}</Link>
      </Button>
    </AuthCard>
  );
}
export default function SessionExpiredPage() {
  return (
    <Suspense>
      <Expired />
    </Suspense>
  );
}
