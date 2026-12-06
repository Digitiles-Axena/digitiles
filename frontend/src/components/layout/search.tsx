'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { Camera, Package, Search, Store, Tag, UserRound } from 'lucide-react';
import { catalogService } from '@/services/catalog';
import { useRouter } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

function useDebounced<T>(v: T, ms = 200) {
  const [d, setD] = React.useState(v);
  React.useEffect(() => {
    const id = setTimeout(() => setD(v), ms);
    return () => clearTimeout(id);
  }, [v, ms]);
  return d;
}
const ICON = {
  product: Package,
  category: Tag,
  partner: Store,
  professional: UserRound,
  query: Search,
} as const;

/** Autosuggest combobox (DT-004): keyboard navigable, Bengali + English, typo tolerant (server side). */
export function SearchBox({
  size = 'md',
  autoFocus,
  onDone,
  showProButton,
  className,
}: {
  size?: 'md' | 'lg';
  autoFocus?: boolean;
  onDone?: () => void;
  showProButton?: boolean;
  className?: string;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [q, setQ] = React.useState('');
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(-1);
  const dq = useDebounced(q.trim());
  const listId = React.useId();
  const s = useQuery({
    queryKey: ['suggest', dq],
    queryFn: () => catalogService.suggest(dq),
    enabled: dq.length > 0,
    staleTime: 30_000,
  });
  const items = s.data?.items ?? [];
  const go = (href: string) => {
    setOpen(false);
    onDone?.();
    router.push(href);
  };
  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (active >= 0 && items[active]) go(items[active].href);
    else if (q.trim()) go(`/marketplace?q=${encodeURIComponent(q.trim())}`);
  };

  return (
    <form role="search" onSubmit={submit} className={cn('relative', className)}>
      <div className={cn('flex gap-2', size === 'lg' && 'flex-col sm:flex-row')}>
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted"
            aria-hidden
          />
          <input
            role="combobox"
            aria-expanded={open && items.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
            aria-label={t('search.label')}
            autoFocus={autoFocus}
            value={q}
            placeholder={t('search.placeholder')}
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
              setActive(-1);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActive((a) => Math.min(items.length - 1, a + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActive((a) => Math.max(-1, a - 1));
              } else if (e.key === 'Escape') setOpen(false);
            }}
            className={cn(
              'w-full rounded-ctl border border-border bg-card pl-9 pr-11 text-base placeholder:text-text-muted focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25',
              size === 'lg' ? 'h-[52px]' : 'h-ctl',
            )}
          />
          <button
            type="button"
            onClick={() => go('/image-search')}
            className="absolute right-1.5 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-ctl text-text-muted hover:bg-fill-subtle hover:text-primary"
            aria-label={t('search.byImage')}
          >
            <Camera className="size-4" />
          </button>
        </div>
        <Button
          type="submit"
          size={size === 'lg' ? 'lg' : 'md'}
          className={size === 'lg' ? 'sm:w-32' : undefined}
        >
          {t('actions.search')}
        </Button>
        {showProButton && (
          <Button
            type="button"
            variant="secondary"
            size="lg"
            onClick={() => go(`/professionals${q ? `?q=${encodeURIComponent(q)}` : ''}`)}
          >
            {t('home.findPro')}
          </Button>
        )}
      </div>
      {open && dq && (
        <ul
          id={listId}
          role="listbox"
          className="absolute inset-x-0 top-full z-40 mt-1 max-h-80 overflow-y-auto rounded-card border border-border bg-card p-1 shadow-overlay"
        >
          {s.isLoading && <li className="px-3 py-2 text-sm text-text-muted">{t('states.loading')}</li>}
          {!s.isLoading && items.length === 0 && (
            <li className="px-3 py-2 text-sm text-text-muted">{t('states.noResults')}</li>
          )}
          {items.map((it, i) => {
            const Icon = ICON[it.kind];
            return (
              <li
                key={`${it.kind}-${it.href}`}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => {
                  e.preventDefault();
                  go(it.href);
                }}
                onMouseEnter={() => setActive(i)}
                className={cn(
                  'flex cursor-pointer items-center gap-2 rounded-ctl px-3 py-2 text-base',
                  i === active && 'bg-fill-subtle',
                )}
              >
                <Icon className="size-4 shrink-0 text-text-muted" aria-hidden />
                <span className="truncate">
                  {it.kind === 'query' ? t('search.allResults', { q: it.label }) : it.label}
                </span>
                <span className="ml-auto text-2xs uppercase text-text-muted">
                  {t(`search.kind.${it.kind}` as 'search.kind.product')}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </form>
  );
}
