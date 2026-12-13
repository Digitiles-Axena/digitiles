import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ADMIN_CONSOLE_AVAILABLE } from '@/lib/admin-access';

/** Admin is never linked from shipped public markup and is excluded from indexing. */
export const metadata: Metadata = { robots: { index: false, follow: false, nocache: true } };

export default function AdminRoot({ children }: { children: React.ReactNode }) {
  // No real sign-in behind this build (production on the mock API): there is no admin console to serve.
  if (!ADMIN_CONSOLE_AVAILABLE) notFound();
  return <>{children}</>;
}
