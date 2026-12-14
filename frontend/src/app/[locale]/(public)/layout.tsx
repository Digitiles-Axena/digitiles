import {
  BottomBar,
  CookieNotice,
  FloatingContact,
  Footer,
  PublicHeader,
} from '@/components/layout/public-shell';
import { LogoIntro } from '@/components/layout/logo-intro';

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <LogoIntro />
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
