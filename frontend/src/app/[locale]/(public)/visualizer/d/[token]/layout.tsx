import type { Metadata } from 'next';

// Unlisted share links: never indexed, and the link is not sent on to other sites.
export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
};

export default function SharedDesignLayout({ children }: { children: React.ReactNode }) {
  return children;
}
