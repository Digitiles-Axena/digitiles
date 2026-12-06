import {
  BottomBar,
  CookieNotice,
  FloatingContact,
  Footer,
  PublicHeader,
} from '@/components/layout/public-shell';

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PublicHeader />
      <main id="main" className="min-h-[60vh] pb-20 md:pb-0">
        {children}
      </main>
      <Footer />
      <FloatingContact />
      <CookieNotice />
      <BottomBar />
    </>
  );
}
