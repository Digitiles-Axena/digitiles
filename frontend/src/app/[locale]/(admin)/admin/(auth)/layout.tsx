import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { ADMIN_AUTH_KEYS } from '@/lib/admin-access';

/** Sign-in and two-step screens: public messages plus the few admin texts they show, never the console's. */
export default async function AdminAuthLayout({ children }: { children: React.ReactNode }) {
  const { admin, ...messages } = await getMessages();
  const all = (admin ?? {}) as Record<string, unknown>;
  const auth = Object.fromEntries(ADMIN_AUTH_KEYS.filter((k) => k in all).map((k) => [k, all[k]]));
  return (
    <NextIntlClientProvider messages={{ ...messages, admin: auth } as typeof messages}>
      {children}
    </NextIntlClientProvider>
  );
}
