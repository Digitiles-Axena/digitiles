'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, Heart, Home, Menu, MessageCircle, PhoneCall, Search, UserRound, X } from 'lucide-react';
import { Link, usePathname } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { Logo } from '@/components/domain/logo';
import { useSession } from '@/hooks/use-session';
import {
  AuthArea,
  LanguageSwitch,
  SavedCartIcons,
  SearchOverlayButton,
  ThemeToggle,
} from './header-controls';
import { CallbackForm } from '@/components/domain/callback-form';
import { WHATSAPP_URL } from '@/components/domain/contact-menu';
import { cn } from '@/lib/utils';

const NAV = [
  { key: 'marketplace', href: '/marketplace', mega: true },
  { key: 'visualize', href: '/visualizer' },
  { key: 'services', href: '/services' },
  { key: 'guide', href: '/guide' },
  { key: 'pinboard', href: '/pinboard' },
  { key: 'catalogues', href: '/catalogues' },
] as const;

const MEGA: { key: string; links: { key: string; href: string }[] }[] = [
  {
    key: 'bySpace',
    links: ['bathroom', 'kitchen', 'living', 'bedroom', 'balcony', 'outdoor', 'commercial'].map((s) => ({
      key: `space.${s}`,
      href: `/marketplace?space=${s}`,
    })),
  },
  {
    key: 'byType',
    links: [
      { key: 'cat.floor-tiles', href: '/marketplace?category=floor-tiles' },
      { key: 'cat.wall-tiles', href: '/marketplace?category=wall-tiles' },
      { key: 'type.porcelain', href: '/marketplace?type=porcelain' },
      { key: 'type.gvt', href: '/marketplace?type=gvt' },
      { key: 'type.mosaic', href: '/marketplace?type=mosaic' },
    ],
  },
  {
    key: 'byDesign',
    links: ['marble', 'wood', 'stone', 'concrete', 'terrazzo', 'mosaic'].map((d) => ({
      key: `design.${d}`,
      href: `/marketplace?design=${d}`,
    })),
  },
  {
    key: 'bySizeColour',
    links: [
      { key: 'size.600', href: '/marketplace?size=600%C3%97600%20mm' },
      { key: 'size.800', href: '/marketplace?size=800%C3%97800%20mm' },
      { key: 'size.300600', href: '/marketplace?size=300%C3%97600%20mm' },
      { key: 'colour.white', href: '/marketplace?colour=white' },
      { key: 'colour.grey', href: '/marketplace?colour=grey' },
      { key: 'colour.beige', href: '/marketplace?colour=beige' },
    ],
  },
  {
    key: 'more',
    links: [
      { key: 'cat.stone-brick-cladding', href: '/marketplace?category=stone-brick-cladding' },
      { key: 'cat.wall-panels', href: '/marketplace?category=wall-panels' },
      { key: 'cat.sanitary-ware', href: '/marketplace?category=sanitary-ware' },
      { key: 'cat.adhesive-grout', href: '/marketplace?category=adhesive-grout' },
      { key: 'cat.cement-mortar', href: '/marketplace?category=cement-mortar' },
      { key: 'cat.installation-accessories', href: '/marketplace?category=installation-accessories' },
    ],
  },
];

function MegaMenu() {
  const t = useTranslations();
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  // A click "pins" the menu open: moving the cursor away no longer closes it.
  const pinned = React.useRef(false);
  const closeTimer = React.useRef<ReturnType<typeof setTimeout>>(undefined);

  const cancelClose = React.useCallback(() => clearTimeout(closeTimer.current), []);
  const show = () => {
    cancelClose();
    setOpen(true);
  };
  const pin = () => {
    pinned.current = true;
    show();
  };
  const close = React.useCallback(() => {
    cancelClose();
    pinned.current = false;
    setOpen(false);
  }, [cancelClose]);
  // Short grace period so a cursor that slips off the menu can come back.
  const closeSoon = () => {
    cancelClose();
    if (!pinned.current) closeTimer.current = setTimeout(() => setOpen(false), 300);
  };

  React.useEffect(() => {
    // Stay open when the pinned click is what brought us to the marketplace.
    if (!(pinned.current && pathname === '/marketplace')) close();
  }, [pathname, close]);
  React.useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      cancelClose();
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [close, cancelClose]);
  const active = pathname.startsWith('/marketplace');
  return (
    // Full header height, so there is no dead gap between the trigger and the menu.
    <div
      ref={ref}
      className="flex h-header items-center"
      onMouseEnter={cancelClose}
      onMouseLeave={closeSoon}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) close();
      }}
    >
      <div className="flex items-center">
        <Link
          href="/marketplace"
          onMouseEnter={show}
          onClick={(e) => {
            if (!(e.metaKey || e.ctrlKey || e.shiftKey)) pin();
          }}
          className={cn(
            'rounded-ctl px-3 py-2 text-sm transition-colors hover:text-primary',
            active ? 'font-bold text-text' : 'text-text-muted',
          )}
          aria-current={active ? 'page' : undefined}
        >
          {t('nav.marketplace')}
        </Link>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="mega-menu"
          aria-label={t('nav.marketplaceMenu')}
          onClick={() => (pinned.current ? close() : pin())}
          className="-ml-2 rounded p-1 text-text-muted hover:text-primary"
        >
          <ChevronDown className={cn('size-3.5 transition-transform', open && 'rotate-180')} />
        </button>
      </div>
      <AnimatePresence>
        {open && (
          <motion.div
            id="mega-menu"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            // Centred on the header (not the trigger) so it never runs off screen.
            className="pointer-events-none absolute inset-x-0 top-full z-40 flex justify-center pt-1"
          >
            <div className="pointer-events-auto w-[min(960px,92vw)] rounded-card border border-border bg-card p-5 shadow-overlay">
              <div className="grid grid-cols-5 gap-5">
                {MEGA.map((col) => (
                  <div key={col.key}>
                    <p className="mb-2 text-xs font-bold uppercase tracking-wide text-text-muted">
                      {t(`mega.${col.key}` as 'mega.bySpace')}
                    </p>
                    <ul className="space-y-1">
                      {col.links.map((l) => (
                        <li key={l.key}>
                          <Link
                            href={l.href}
                            onClick={close}
                            className="block rounded px-1 py-1 text-base hover:bg-fill-subtle hover:text-primary"
                          >
                            {t(`taxonomy.${l.key}` as 'taxonomy.space.bathroom')}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function PublicHeader() {
  const t = useTranslations();
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-ctl focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-fg"
      >
        {t('a11y.skip')}
      </a>
      <div className="container flex h-[60px] items-center gap-3 md:h-header">
        <MobileDrawer />
        <Logo priority />
        <nav
          aria-label={t('a11y.mainNav')}
          className="ml-6 hidden flex-1 items-center justify-center gap-1 lg:flex xl:gap-4"
        >
          {NAV.map((n) =>
            n.key === 'marketplace' ? (
              <MegaMenu key={n.key} />
            ) : (
              <Link
                key={n.key}
                href={n.href}
                aria-current={pathname.startsWith(n.href) ? 'page' : undefined}
                className={cn(
                  'rounded-ctl px-3 py-2 text-sm transition-colors hover:text-primary',
                  pathname.startsWith(n.href) ? 'font-bold text-text' : 'text-text-muted',
                )}
              >
                {t(`nav.${n.key}` as 'nav.visualize')}
              </Link>
            ),
          )}
        </nav>
        <div className="ml-auto flex items-center gap-1 md:gap-2">
          <div className="hidden md:flex md:items-center md:gap-1">
            <SearchOverlayButton />
            <SavedCartIcons />
          </div>
          <AuthArea />
          <LanguageSwitch className="hidden sm:inline-flex" />
          <ThemeToggle className="hidden sm:inline-flex" />
        </div>
      </div>
    </header>
  );
}

function MobileDrawer() {
  const t = useTranslations();
  const [open, setOpen] = React.useState(false);
  const pathname = usePathname();
  React.useEffect(() => setOpen(false), [pathname]);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label={t('a11y.openMenu')}>
          <Menu />
        </Button>
      </DialogTrigger>
      <DialogContent
        side="left"
        title={<span className="flex items-center gap-2">DigiTiles</span>}
        closeLabel={t('actions.close')}
      >
        <nav aria-label={t('a11y.mainNav')} className="space-y-1">
          {[
            { key: 'home', href: '/' },
            ...NAV,
            { key: 'dealers', href: '/dealers' },
            { key: 'professionals', href: '/professionals' },
            { key: 'calculator', href: '/calculator' },
            { key: 'assistant', href: '/assistant' },
            { key: 'help', href: '/help' },
          ].map((n) => (
            <Link
              key={n.key}
              href={n.href}
              aria-current={
                (n.href === '/' ? pathname === '/' : pathname.startsWith(n.href)) ? 'page' : undefined
              }
              className={cn(
                'flex min-h-[44px] items-center rounded-ctl px-3 text-base hover:bg-fill-subtle',
                (n.href === '/' ? pathname === '/' : pathname.startsWith(n.href)) &&
                  'bg-primary-tint font-semibold text-primary-on-tint',
              )}
            >
              {t(`nav.${n.key}` as 'nav.home')}
            </Link>
          ))}
        </nav>
        <div className="mt-6 flex gap-2 border-t border-border pt-4">
          <LanguageSwitch />
          <ThemeToggle />
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Mobile bottom bar: হোম, খুঁজুন, সেভ, অ্যাকাউন্ট (Figma 28). */
export function BottomBar() {
  const t = useTranslations();
  const pathname = usePathname();
  const { signedIn } = useSession();
  const items = [
    { key: 'home', href: '/', icon: Home },
    { key: 'searchTab', href: '/marketplace', icon: Search },
    { key: 'saved', href: '/pinboard', icon: Heart },
    { key: 'account', href: signedIn ? '/account' : '/login', icon: UserRound },
  ] as const;
  return (
    <nav
      aria-label={t('a11y.bottomNav')}
      className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {items.map(({ key, href, icon: Icon }) => {
        const active = href === '/' ? pathname === '/' : pathname.startsWith(href);
        return (
          <Link
            key={key}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-xs',
              active ? 'font-semibold text-primary' : 'text-text-muted',
            )}
          >
            <Icon className="size-5" aria-hidden />
            {t(`nav.${key}` as 'nav.home')}
          </Link>
        );
      })}
    </nav>
  );
}

export function Footer() {
  const t = useTranslations();
  const cols = [
    {
      key: 'categories',
      links: [
        ['cat.floor-tiles', '/marketplace?category=floor-tiles'],
        ['cat.wall-tiles', '/marketplace?category=wall-tiles'],
        ['cat.sanitary-ware', '/marketplace?category=sanitary-ware'],
        ['cat.stone-brick-cladding', '/marketplace?category=stone-brick-cladding'],
        ['cat.adhesive-grout', '/marketplace?category=adhesive-grout'],
      ],
    },
    {
      key: 'services',
      links: [
        ['footer.dealers', '/dealers'],
        ['footer.professionals', '/professionals'],
        ['footer.calculator', '/calculator'],
        ['footer.visualizer', '/visualizer'],
        ['footer.transport', '/transport'],
      ],
    },
    {
      key: 'guides',
      links: [
        ['footer.guideHub', '/guide'],
        ['footer.blog', '/guide?kind=blog'],
        ['footer.inspiration', '/inspiration'],
        ['footer.faq', '/help'],
      ],
    },
    {
      key: 'company',
      links: [
        ['footer.about', '/about'],
        ['footer.careers', '/careers'],
        ['footer.partner', '/register?role=partner'],
        ['footer.pro', '/register?role=professional'],
      ],
    },
    {
      key: 'policies',
      links: [
        ['footer.terms', '/terms'],
        ['footer.privacy', '/privacy'],
        ['footer.contact', '/contact'],
      ],
    },
  ];
  return (
    <footer className="mt-10 border-t border-border bg-card pb-20 md:pb-0">
      <div className="container grid gap-8 py-10 md:grid-cols-3 lg:grid-cols-6">
        <div className="md:col-span-1">
          <Logo />
          <p className="mt-3 text-sm text-text-muted">{t('footer.verifiedNote')}</p>
          <div className="mt-3 grid w-fit grid-cols-2 gap-2 text-center text-sm">
            {['Facebook', 'YouTube', 'Instagram', 'LinkedIn'].map((s) => (
              <span key={s} className="rounded-pill bg-fill-subtle px-2.5 py-1 text-2xs text-text-muted">
                {s}
              </span>
            ))}
          </div>
        </div>
        {cols.map((c) => (
          <div key={c.key}>
            <p className="mb-3 text-sm font-bold">{t(`footer.col.${c.key}` as 'footer.col.categories')}</p>
            <ul className="space-y-2">
              {c.links.map(([k, h]) => (
                <li key={k}>
                  <Link href={h} className="text-sm text-text-muted hover:text-primary">
                    {k.startsWith('cat.')
                      ? t(`taxonomy.${k}` as 'taxonomy.cat.floor-tiles')
                      : t(k as 'footer.about')}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-border">
        <div className="container flex flex-col items-center justify-between gap-3 py-4 text-xs text-text-muted md:flex-row">
          <p>
            © {new Date().getFullYear()} DigiTiles. {t('footer.rights')}
          </p>
          <div className="flex items-center gap-2">
            <LanguageSwitch />
            <span>{t('footer.contactLine')}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

/** Floating WhatsApp + callback (always present on public pages). */
export function FloatingContact() {
  const t = useTranslations();
  const [open, setOpen] = React.useState(false);
  // On phones the assistant's message box sits where these buttons float, covering Send.
  const hideOnMobile = usePathname().startsWith('/assistant');
  return (
    <div
      className={cn(
        'fixed bottom-20 right-4 z-30 flex flex-col gap-2 md:bottom-6',
        hideOnMobile && 'max-md:hidden',
      )}
    >
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button
            size="icon"
            className="size-12 rounded-full shadow-overlay"
            aria-label={t('callback.title')}
          >
            <PhoneCall />
          </Button>
        </DialogTrigger>
        <DialogContent
          title={t('callback.title')}
          description={t('callback.subtitle')}
          closeLabel={t('actions.close')}
        >
          <CallbackForm onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
      <a
        href={WHATSAPP_URL}
        target="_blank"
        rel="noopener noreferrer nofollow"
        aria-label={t('callback.whatsapp')}
        className="grid size-12 place-items-center rounded-full bg-success text-white shadow-overlay hover:bg-success/90"
      >
        <MessageCircle className="size-5" />
      </a>
    </div>
  );
}

export function CookieNotice() {
  const t = useTranslations();
  const [show, setShow] = React.useState(false);
  React.useEffect(() => {
    setShow(!document.cookie.includes('dt_cookie_ok=1'));
  }, []);
  if (!show) return null;
  return (
    <div
      role="region"
      aria-label={t('cookie.title')}
      className="fixed inset-x-3 bottom-20 z-40 mx-auto max-w-xl rounded-card border border-border bg-card p-4 shadow-overlay md:bottom-6"
    >
      <p className="text-sm">{t('cookie.body')}</p>
      <div className="mt-3 flex justify-end gap-2">
        <Button size="sm" variant="secondary" asChild>
          <Link href="/privacy">{t('cookie.more')}</Link>
        </Button>
        <Button
          size="sm"
          onClick={() => {
            document.cookie = 'dt_cookie_ok=1; path=/; max-age=31536000; SameSite=Lax';
            setShow(false);
          }}
        >
          {t('cookie.accept')}
        </Button>
      </div>
      <button
        className="absolute right-2 top-2 rounded p-1 text-text-muted"
        aria-label={t('actions.close')}
        onClick={() => setShow(false)}
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
