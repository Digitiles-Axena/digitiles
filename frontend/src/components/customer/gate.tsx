'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import {
  Bell,
  ClipboardList,
  FolderKanban,
  Heart,
  LayoutDashboard,
  MapPin,
  Package,
  Palette,
  CalendarCheck,
  UserRound,
} from 'lucide-react';
import { useSession } from '@/hooks/use-session';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { WorkspaceGuard } from '@/components/layout/guard';
import { ListSkeleton } from '@/components/domain/states';
import { cn } from '@/lib/utils';

/** Profile, notifications and saved designs are open to any signed-in user; the rest needs the customer role. */
const ANY_ROLE = ['/account/profile', '/account/notifications', '/account/designs'];

export function CustomerGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const s = useSession();
  const router = useRouter();
  const open = ANY_ROLE.some((p) => pathname.startsWith(p));
  React.useEffect(() => {
    if (open && !s.isLoading && !s.signedIn) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [open, s.isLoading, s.signedIn, pathname, router]);
  if (open)
    return s.signedIn ? (
      <>{children}</>
    ) : (
      <div className="container py-10">
        <ListSkeleton />
      </div>
    );
  return <WorkspaceGuard workspace="customer">{children}</WorkspaceGuard>;
}

const NAV = [
  ['overview', '/account', LayoutDashboard, true],
  ['rfqs', '/account/rfqs', ClipboardList],
  ['orders', '/account/orders', Package],
  ['bookings', '/account/bookings', CalendarCheck],
  ['projects', '/account/projects', FolderKanban],
  ['designs', '/account/designs', Palette],
  ['saved', '/pinboard', Heart],
  ['addresses', '/account/addresses', MapPin],
  ['notifications', '/account/notifications', Bell],
  ['profile', '/account/profile', UserRound],
] as const;

export function AccountFrame({ children }: { children: React.ReactNode }) {
  const t = useTranslations();
  const pathname = usePathname();
  const { has } = useSession();
  const open = ['profile', 'notifications', 'designs'];
  const items = has('customer') ? NAV : NAV.filter(([k]) => open.includes(k));
  return (
    <div className="container grid gap-6 pb-20 pt-6 lg:grid-cols-[220px_1fr]">
      <nav aria-label={t('account.nav')} className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
        <ul className="flex gap-1 lg:sticky lg:top-24 lg:flex-col">
          {items.map(([k, href, Icon, exact]) => {
            const active = exact ? pathname === href : pathname.startsWith(href);
            return (
              <li key={k}>
                <Link
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-ctl px-3 text-base',
                    active ? 'bg-primary-tint font-semibold text-primary-on-tint' : 'hover:bg-fill-subtle',
                  )}
                >
                  <Icon className="size-4" aria-hidden />
                  {t(`account.navItems.${k}`)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
