'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Menu, type LucideIcon } from 'lucide-react';
import type { Workspace } from '@/contracts';
import { Link, usePathname } from '@/i18n/navigation';
import { Logo } from '@/components/domain/logo';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import { AccountMenu, LanguageSwitch, NotificationBell, ThemeToggle } from './header-controls';
import { cn } from '@/lib/utils';

export type NavItem = { key: string; href: string; icon: LucideIcon; exact?: boolean; mobile?: boolean };

function isActive(pathname: string, item: NavItem) {
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/**
 * Private workspace chrome (Figma 15–26, 30): workspace chip + top nav, WORKSPACE side rail on desktop,
 * bottom bar + drawer on mobile. Never linked from public navigation.
 */
export function WorkspaceShell({
  workspace,
  label,
  rail,
  top,
  children,
}: {
  workspace: Workspace;
  label: string;
  rail: NavItem[];
  top: NavItem[];
  children: React.ReactNode;
}) {
  const t = useTranslations();
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => setOpen(false), [pathname]);
  const homeHref = rail[0]?.href ?? '/';
  const RailList = (
    <nav aria-label={label}>
      <p className="mb-2 px-3 text-xs font-bold uppercase tracking-wide text-text-muted">
        {t(`workspace.rail.${workspace}` as 'workspace.rail.partner')}
      </p>
      <ul className="space-y-1">
        {rail.map((it) => {
          const active = isActive(pathname, it);
          return (
            <li key={it.key}>
              <Link
                href={it.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-[44px] items-center gap-3 rounded-ctl px-3 text-base transition-colors',
                  active
                    ? 'bg-primary-tint font-semibold text-primary-on-tint'
                    : 'text-text hover:bg-fill-subtle',
                )}
              >
                <it.icon className="size-4 shrink-0" aria-hidden />
                {t(`ws.${it.key}` as 'ws.overview')}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
  const bottom = rail.filter((r) => r.mobile).slice(0, 4);
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-border bg-card">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-ctl focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-fg"
        >
          {t('a11y.skip')}
        </a>
        <div className="flex h-[60px] items-center gap-3 px-3 md:h-header md:px-8">
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label={t('a11y.openMenu')}>
                <Menu />
              </Button>
            </DialogTrigger>
            <DialogContent side="left" title={label} closeLabel={t('actions.close')}>
              {RailList}
            </DialogContent>
          </Dialog>
          <Logo href={homeHref} compact />
          <span
            className="hidden rounded-pill bg-fill-subtle px-4 py-1.5 text-xs font-bold uppercase tracking-wide md:inline-block"
            data-testid="workspace-chip"
          >
            {label}
          </span>
          <nav aria-label={t('a11y.workspaceTop')} className="ml-4 hidden items-center gap-1 xl:flex">
            {top.map((it) => (
              <Link
                key={it.key}
                href={it.href}
                aria-current={isActive(pathname, it) ? 'page' : undefined}
                className={cn(
                  'rounded-ctl px-3 py-2 text-sm',
                  isActive(pathname, it) ? 'font-bold text-text' : 'text-text-muted hover:text-primary',
                )}
              >
                {t(`ws.${it.key}` as 'ws.overview')}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1 md:gap-2">
            <NotificationBell />
            <AccountMenu />
            <LanguageSwitch className="hidden sm:inline-flex" />
            <ThemeToggle className="hidden sm:inline-flex" />
          </div>
        </div>
      </header>
      <div className="flex">
        <aside className="top-header sticky hidden h-[calc(100vh-76px)] w-[250px] shrink-0 overflow-y-auto border-r border-border bg-card px-3.5 py-6 lg:block">
          {RailList}
        </aside>
        <main id="main" className="min-w-0 flex-1 px-4 pb-24 pt-5 md:px-8 md:pt-8 lg:pb-10">
          {children}
        </main>
      </div>
      {bottom.length > 0 && (
        <nav
          aria-label={t('a11y.bottomNav')}
          className="fixed inset-x-0 bottom-0 z-30 grid border-t border-border bg-card pb-[env(safe-area-inset-bottom)] lg:hidden"
          style={{ gridTemplateColumns: `repeat(${bottom.length}, minmax(0,1fr))` }}
        >
          {bottom.map((it) => (
            <Link
              key={it.key}
              href={it.href}
              aria-current={isActive(pathname, it) ? 'page' : undefined}
              className={cn(
                'flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-xs',
                isActive(pathname, it) ? 'font-semibold text-primary' : 'text-text-muted',
              )}
            >
              <it.icon className="size-5" aria-hidden />
              {t(`ws.${it.key}` as 'ws.overview')}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
