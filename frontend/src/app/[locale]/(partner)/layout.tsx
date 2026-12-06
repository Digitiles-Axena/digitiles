import type { Metadata } from 'next';
import { PartnerShell } from '@/components/partner/shell';

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function PartnerLayout({ children }: { children: React.ReactNode }) {
  return <PartnerShell>{children}</PartnerShell>;
}
