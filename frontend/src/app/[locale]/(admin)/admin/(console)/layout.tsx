import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { AdminConsoleShell } from './console-shell';

/**
 * The console adds its own texts (the root layout leaves them out of every other page). The console's screens still
 * come to the browser as JavaScript like any other page, so nothing here is secret: every admin action is checked by
 * the API, which is what keeps the console safe.
 */
export default async function AdminConsoleLayout({ children }: { children: React.ReactNode }) {
  const messages = await getMessages();
  return (
    <NextIntlClientProvider messages={messages}>
      <AdminConsoleShell>{children}</AdminConsoleShell>
    </NextIntlClientProvider>
  );
}
