import { getTranslations } from 'next-intl/server';
import { SearchX } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { PublicHeader, Footer } from '@/components/layout/public-shell';

export default async function NotFound() {
  const t = await getTranslations();
  return (
    <>
      <PublicHeader />
      <main
        id="main"
        className="container flex min-h-[60vh] flex-col items-center justify-center py-16 text-center"
      >
        <SearchX className="size-12 text-primary" aria-hidden />
        <h1 className="mt-4 text-xl">{t('notFound.title')}</h1>
        <p className="mt-1 max-w-md text-text-muted">{t('notFound.body')}</p>
        <div className="mt-6 flex gap-2">
          <Button asChild>
            <Link href="/">{t('nav.home')}</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/marketplace">{t('nav.marketplace')}</Link>
          </Button>
        </div>
      </main>
      <Footer />
    </>
  );
}
