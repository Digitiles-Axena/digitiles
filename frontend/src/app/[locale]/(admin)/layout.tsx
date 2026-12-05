import type { Metadata } from 'next';

/** Admin is never linked from shipped public markup and is excluded from indexing. */
export const metadata: Metadata = { robots: { index: false, follow: false, nocache: true } };

export default function AdminRoot({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
