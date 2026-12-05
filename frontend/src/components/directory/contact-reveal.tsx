'use client';
import { useTranslations } from 'next-intl';
import { useMutation } from '@tanstack/react-query';
import { Phone, Mail } from 'lucide-react';
import { directoryService } from '@/services/catalog';
import { useSession } from '@/hooks/use-session';
import { Link, usePathname } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';

/** Contact details are never in public HTML; they are fetched on demand for signed-in users only. */
export function ContactReveal({ partnerId }: { partnerId: string }) {
  const t = useTranslations();
  const { signedIn } = useSession();
  const pathname = usePathname();
  const m = useMutation({ mutationFn: () => directoryService.partnerContact(partnerId) });
  return (
    <div className="card space-y-2 p-4">
      <p className="font-semibold">{t('storefront.contact')}</p>
      {!signedIn ? (
        <p className="text-sm text-text-muted">
          {t('product.contactSignIn')}{' '}
          <Link className="font-semibold text-primary" href={`/login?next=${encodeURIComponent(pathname)}`}>
            {t('auth.login')}
          </Link>
        </p>
      ) : m.data?.contact ? (
        <ul className="space-y-1 text-base">
          <li className="flex items-center gap-2">
            <Phone className="size-4" aria-hidden />
            <a href={`tel:${m.data.contact.phone}`}>{m.data.contact.phone}</a>
          </li>
          <li className="flex items-center gap-2">
            <Mail className="size-4" aria-hidden />
            <a href={`mailto:${m.data.contact.email}`}>{m.data.contact.email}</a>
          </li>
        </ul>
      ) : (
        <Button variant="secondary" block loading={m.isPending} onClick={() => m.mutate()}>
          {t('product.showContact')}
        </Button>
      )}
      {m.data && !m.data.contact && <p className="text-sm text-text-muted">{t('product.contactHidden')}</p>}
      <Button asChild block>
        <Link href={`/rfq/new?partner=${partnerId}`}>{t('product.requestQuote')}</Link>
      </Button>
    </div>
  );
}
