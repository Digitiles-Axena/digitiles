'use client';
import * as React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  Bell,
  Heart,
  LogOut,
  Moon,
  Search,
  ShoppingCart,
  Sun,
  UserRound,
  Repeat,
  LayoutDashboard,
} from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog';
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownLabel,
  DropdownSeparator,
  DropdownTrigger,
} from '@/components/ui/dropdown';
import { usePrefs } from '@/components/providers';
import { useSession } from '@/hooks/use-session';
import { useCart, useNotifications, useSaved } from '@/hooks/use-api';
import { useFormat } from '@/hooks/use-format';
import { authService, meService } from '@/services/auth';
import { WORKSPACE_HOME } from '@/domain/access';
import { SearchBox } from './search';
import { cn } from '@/lib/utils';

export function LanguageSwitch({ className }: { className?: string }) {
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const other = locale === 'bn' ? 'en' : 'bn';
  return (
    <Button
      variant="secondary"
      size="sm"
      className={cn('h-ctl min-w-11 px-3', className)}
      lang={other}
      aria-label={other === 'en' ? 'Switch to English' : 'বাংলায় দেখুন'}
      onClick={() =>
        router.replace(pathname + (typeof window !== 'undefined' ? window.location.search : ''), {
          locale: other,
        })
      }
    >
      {other === 'en' ? 'EN' : 'বাংলা'}
    </Button>
  );
}

export function ThemeToggle({ className }: { className?: string }) {
  const t = useTranslations();
  const { theme, setTheme } = usePrefs();
  return (
    <Button
      variant="secondary"
      size="icon"
      className={className}
      aria-label={theme === 'dark' ? t('a11y.lightTheme') : t('a11y.darkTheme')}
      onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
    >
      {theme === 'dark' ? <Sun /> : <Moon />}
    </Button>
  );
}

export function SearchOverlayButton() {
  const t = useTranslations();
  const [open, setOpen] = React.useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t('search.label')}>
          <Search />
        </Button>
      </DialogTrigger>
      <DialogContent
        title={t('search.label')}
        className="top-[12%] translate-y-0 sm:max-w-2xl"
        closeLabel={t('actions.close')}
      >
        <SearchBox autoFocus onDone={() => setOpen(false)} />
        <p className="mt-3 text-xs text-text-muted">{t('search.hint')}</p>
      </DialogContent>
    </Dialog>
  );
}

function CountBadge({ n }: { n?: number }) {
  const f = useFormat();
  if (!n) return null;
  return (
    <span className="absolute -right-0.5 -top-0.5 grid min-w-[18px] place-items-center rounded-full bg-primary px-1 text-2xs font-bold leading-[18px] text-primary-fg">
      {f.num(n)}
    </span>
  );
}

export function SavedCartIcons() {
  const t = useTranslations();
  const saved = useSaved();
  const cart = useCart();
  return (
    <>
      <Button asChild variant="ghost" size="icon" className="relative">
        <Link href="/pinboard" aria-label={t('nav.saved')}>
          <Heart />
          <CountBadge n={saved.data?.items.length} />
        </Link>
      </Button>
      <Button asChild variant="ghost" size="icon" className="relative">
        <Link href="/cart" aria-label={t('nav.cart')}>
          <ShoppingCart />
          <CountBadge n={cart.data?.count} />
        </Link>
      </Button>
    </>
  );
}

/** DT-007 notification panel. */
export function NotificationBell() {
  const t = useTranslations();
  const f = useFormat();
  const n = useNotifications();
  const qc = useQueryClient();
  const markRead = useMutation({
    mutationFn: meService.markAllRead,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
  const items = n.data?.items ?? [];
  const unread = items.filter((x) => !x.read).length;
  return (
    <Dropdown>
      <DropdownTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={t('nav.notifications')}>
          <Bell />
          <CountBadge n={unread} />
        </Button>
      </DropdownTrigger>
      <DropdownContent className="w-[min(92vw,360px)] p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <p className="font-semibold">{t('nav.notifications')}</p>
          {unread > 0 && (
            <button className="text-sm font-semibold text-primary" onClick={() => markRead.mutate()}>
              {t('notifications.markAll')}
            </button>
          )}
        </div>
        <div className="max-h-96 overflow-y-auto p-1">
          {n.isLoading && <p className="p-4 text-sm text-text-muted">{t('states.loading')}</p>}
          {!n.isLoading && items.length === 0 && (
            <p className="p-4 text-sm text-text-muted">{t('states.empty')}</p>
          )}
          {items.map((x) => (
            <DropdownItem key={x.id} asChild className="items-start">
              <Link href={x.href ?? '#'}>
                <span
                  className={cn(
                    'mt-1.5 size-2 shrink-0 rounded-full',
                    x.read ? 'bg-transparent' : 'bg-primary',
                  )}
                  aria-hidden
                />
                <span className="min-w-0">
                  <span className="block font-semibold">{f.tx(x.title)}</span>
                  <span className="block text-sm text-text-muted">{f.tx(x.body)}</span>
                  <span className="block text-2xs text-text-muted">{f.dateTime(x.at)}</span>
                </span>
              </Link>
            </DropdownItem>
          ))}
        </div>
      </DropdownContent>
    </Dropdown>
  );
}

/** Account menu with the workspace switcher: approved, active roles only (Section 5 rule 3). */
export function AccountMenu() {
  const t = useTranslations();
  const { session } = useSession();
  const router = useRouter();
  const qc = useQueryClient();
  if (!session) return null;
  const logout = async () => {
    await authService.logout().catch(() => null);
    qc.clear();
    router.push('/');
    router.refresh();
  };
  return (
    <Dropdown>
      <DropdownTrigger asChild>
        <Button variant="secondary" size="sm" className="h-ctl gap-2" aria-label={t('nav.account')}>
          <span className="grid size-6 place-items-center rounded-full bg-primary-tint text-xs font-bold text-primary-on-tint">
            {session.user.name.slice(0, 1)}
          </span>
          <span className="hidden max-w-28 truncate lg:inline">{session.user.name.split(' ')[0]}</span>
        </Button>
      </DropdownTrigger>
      <DropdownContent>
        <DropdownLabel>{session.user.name}</DropdownLabel>
        {session.workspaces.length > 1 && (
          <DropdownLabel className="flex items-center gap-1 normal-case">
            <Repeat className="size-3" />
            {t('nav.switchWorkspace')}
          </DropdownLabel>
        )}
        {session.workspaces.map((ws) => (
          <DropdownItem key={ws} onSelect={() => router.push(WORKSPACE_HOME[ws])}>
            <LayoutDashboard className="size-4" />
            {t(`workspace.${ws}` as 'workspace.customer')}
          </DropdownItem>
        ))}
        <DropdownSeparator />
        <DropdownItem onSelect={() => router.push('/account/profile')}>
          <UserRound className="size-4" />
          {t('nav.profile')}
        </DropdownItem>
        <DropdownItem onSelect={logout} data-testid="logout">
          <LogOut className="size-4" />
          {t('nav.logout')}
        </DropdownItem>
      </DropdownContent>
    </Dropdown>
  );
}

export function AuthArea() {
  const t = useTranslations();
  const { signedIn, isLoading } = useSession();
  if (isLoading) return <span className="skeleton h-ctl w-24" aria-hidden />;
  if (!signedIn)
    return (
      <Button asChild className="px-4 md:px-6">
        <Link href="/login">{t('nav.loginEnter')}</Link>
      </Button>
    );
  return (
    <>
      <NotificationBell />
      <AccountMenu />
    </>
  );
}
