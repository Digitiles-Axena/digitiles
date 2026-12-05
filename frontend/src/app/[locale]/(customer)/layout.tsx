import { BottomBar, Footer, PublicHeader } from '@/components/layout/public-shell';
import { CustomerGate } from '@/components/customer/gate';

export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PublicHeader />
      <main id="main" className="min-h-[60vh] pb-20 md:pb-0">
        <CustomerGate>{children}</CustomerGate>
      </main>
      <Footer />
      <BottomBar />
    </>
  );
}
