'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { motion } from 'motion/react';
import { Check, ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/hooks/use-format';
import { cn } from '@/lib/utils';

export function PageHeader({
  title,
  subtitle,
  actions,
  titleAside,
  crumbs,
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  /** Small control kept on the title's row, at the far right. */
  titleAside?: React.ReactNode;
  crumbs?: { label: string; href?: string }[];
  className?: string;
}) {
  return (
    <div
      className={cn(
        'mb-5 flex flex-col gap-3 md:mb-6 md:flex-row md:items-end md:justify-between',
        className,
      )}
    >
      <div className="min-w-0">
        {crumbs && (
          <nav aria-label="Breadcrumb" className="mb-1 text-sm text-text-muted">
            <ol className="flex flex-wrap items-center gap-1">
              {crumbs.map((c, i) => (
                <li key={i} className="flex items-center gap-1">
                  {i > 0 && <ChevronRight className="size-3" aria-hidden />}
                  {c.href ? (
                    <Link href={c.href} className="hover:text-primary">
                      {c.label}
                    </Link>
                  ) : (
                    <span aria-current="page">{c.label}</span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        )}
        <div className="flex items-center justify-between gap-3">
          <h1 className="min-w-0 text-xl md:text-xl">{title}</h1>
          {titleAside}
        </div>
        {subtitle && <p className="mt-1 text-base text-text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({
  value,
  label,
  tone = 'primary',
  hint,
  href,
}: {
  value: React.ReactNode;
  label: React.ReactNode;
  tone?: 'primary' | 'text' | 'success';
  hint?: React.ReactNode;
  href?: string;
}) {
  const body = (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      className="card h-full p-4 transition-colors hover:border-text-muted/40 md:p-5"
    >
      <p
        className={cn(
          'text-xl font-bold md:text-[26px]',
          tone === 'primary' ? 'text-primary' : tone === 'success' ? 'text-success-fg' : 'text-text',
        )}
      >
        {value}
      </p>
      <p className="mt-1 text-sm text-text-muted">{label}</p>
      {hint && <p className="mt-1 text-2xs text-text-muted">{hint}</p>}
    </motion.div>
  );
  return href ? (
    <Link href={href} className="block rounded-card">
      {body}
    </Link>
  ) : (
    body
  );
}

/** Status timeline (DT-079/080). */
export function StatusTimeline({
  steps,
  current,
  events,
}: {
  steps: string[];
  current: string;
  events?: { status: string; at: string; by?: string; note?: string }[];
}) {
  const t = useTranslations();
  const f = useFormat();
  const idx = steps.indexOf(current);
  return (
    <ol className="relative space-y-0" aria-label={t('order.timeline')}>
      {steps.map((s, i) => {
        const done = idx >= 0 && i <= idx;
        const ev = events?.find((e) => e.status === s);
        return (
          <li key={s} className="relative flex gap-3 pb-5 last:pb-0">
            {i < steps.length - 1 && (
              <span
                className={cn(
                  'absolute left-[11px] top-6 h-[calc(100%-12px)] w-0.5',
                  i < idx ? 'bg-success' : 'bg-border',
                )}
                aria-hidden
              />
            )}
            <span
              className={cn(
                'z-10 grid size-6 shrink-0 place-items-center rounded-full border-2',
                done ? 'border-success bg-success text-white' : 'border-border bg-card',
                i === idx && 'ring-4 ring-success-tint',
              )}
            >
              {done && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
            </span>
            <div className="-mt-0.5">
              <p className={cn('font-semibold', !done && 'text-text-muted')}>
                {t(`status.${s}` as 'status.placed')}
                {i === idx && <span className="sr-only"> ({t('order.current')})</span>}
              </p>
              {ev && (
                <p className="text-xs text-text-muted">
                  {f.dateTime(ev.at)}
                  {ev.by ? ` • ${ev.by}` : ''}
                  {ev.note ? ` — ${ev.note}` : ''}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="mb-6 flex items-center gap-2 overflow-x-auto" aria-label="Progress">
      {steps.map((s, i) => (
        <li
          key={s}
          className="flex shrink-0 items-center gap-2"
          aria-current={i === current ? 'step' : undefined}
        >
          <span
            className={cn(
              'grid size-7 place-items-center rounded-full text-sm font-bold',
              i < current
                ? 'bg-success text-white'
                : i === current
                  ? 'bg-primary text-primary-fg'
                  : 'bg-fill-subtle text-text-muted',
            )}
          >
            {i < current ? <Check className="size-4" /> : i + 1}
          </span>
          <span className={cn('text-sm', i === current ? 'font-semibold text-text' : 'text-text-muted')}>
            {s}
          </span>
          {i < steps.length - 1 && <span className="h-px w-6 bg-border md:w-10" aria-hidden />}
        </li>
      ))}
    </ol>
  );
}

export function Stars({ value, count }: { value: number; count?: number }) {
  const f = useFormat();
  return (
    <span className="inline-flex items-center gap-1 text-sm" aria-label={`${value} / 5`}>
      <Star className="size-3.5 fill-primary text-primary" aria-hidden />
      <span className="font-semibold">{f.num(value, { maximumFractionDigits: 1 })}</span>
      {count !== undefined && <span className="text-text-muted">({f.num(count)})</span>}
    </span>
  );
}

export function Pagination({
  page,
  pageSize,
  total,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
}) {
  const t = useTranslations();
  const f = useFormat();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <nav className="mt-6 flex items-center justify-center gap-2" aria-label={t('a11y.pagination')}>
      <Button
        variant="secondary"
        size="icon"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
        aria-label={t('actions.prev')}
      >
        <ChevronLeft />
      </Button>
      {Array.from({ length: pages }, (_, i) => i + 1)
        .slice(Math.max(0, page - 3), Math.max(0, page - 3) + 5)
        .map((p) => (
          <Button
            key={p}
            size="icon"
            variant={p === page ? 'primary' : 'secondary'}
            aria-current={p === page ? 'page' : undefined}
            onClick={() => onPage(p)}
          >
            {f.num(p)}
          </Button>
        ))}
      <Button
        variant="secondary"
        size="icon"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
        aria-label={t('actions.next')}
      >
        <ChevronRight />
      </Button>
    </nav>
  );
}

/** Responsive table (DT-213): a real <table> from md up, stacked cards below. */
export function DataTable<T>({
  rows,
  columns,
  rowKey,
  onRowClick,
  caption,
}: {
  rows: T[];
  rowKey: (r: T) => string;
  caption?: string;
  onRowClick?: (r: T) => void;
  columns: {
    key: string;
    header: React.ReactNode;
    cell: (r: T) => React.ReactNode;
    className?: string;
    mobileHidden?: boolean;
  }[];
}) {
  return (
    <>
      <div className="hidden overflow-x-auto rounded-card border border-border bg-card md:block">
        <table className="w-full text-left text-base">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="border-b border-border bg-fill-warm/60 text-sm text-text-muted">
            <tr>
              {columns.map((c) => (
                <th key={c.key} scope="col" className={cn('px-4 py-3 font-semibold', c.className)}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={rowKey(r)}
                className={cn(
                  'border-b border-border last:border-0',
                  onRowClick && 'cursor-pointer hover:bg-fill-subtle/60',
                )}
                onClick={onRowClick ? () => onRowClick(r) : undefined}
              >
                {columns.map((c) => (
                  <td key={c.key} className={cn('px-4 py-3 align-middle', c.className)}>
                    {c.cell(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="space-y-3 md:hidden">
        {rows.map((r) => (
          <li
            key={rowKey(r)}
            className={cn('card space-y-1.5 p-3', onRowClick && 'cursor-pointer')}
            onClick={onRowClick ? () => onRowClick(r) : undefined}
          >
            {columns
              .filter((c) => !c.mobileHidden)
              .map((c) => (
                <div key={c.key} className="flex items-start justify-between gap-3 text-sm">
                  <span className="text-text-muted">{c.header}</span>
                  <span className="text-right">{c.cell(r)}</span>
                </div>
              ))}
          </li>
        ))}
      </ul>
    </>
  );
}

export function Sparkline({
  data,
  className,
  label,
}: {
  data: number[];
  className?: string;
  label?: string;
}) {
  const max = Math.max(1, ...data);
  const pts = data
    .map((v, i) => `${(i / Math.max(1, data.length - 1)) * 100},${30 - (v / max) * 28}`)
    .join(' ');
  return (
    <svg
      viewBox="0 0 100 32"
      className={cn('h-8 w-28', className)}
      role="img"
      aria-label={label}
      preserveAspectRatio="none"
    >
      <polyline
        points={pts}
        fill="none"
        stroke="rgb(var(--primary))"
        strokeWidth="1.6"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function KeyValue({
  rows,
  className,
}: {
  rows: [React.ReactNode, React.ReactNode][];
  className?: string;
}) {
  return (
    <dl className={cn('divide-y divide-border', className)}>
      {rows.map(([k, v], i) => (
        <div key={i} className="grid grid-cols-2 gap-3 py-2.5 text-base">
          <dt className="text-text-muted">{k}</dt>
          <dd className="font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Section({
  title,
  subtitle,
  action,
  children,
  className,
  id,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section className={cn('py-6 md:py-9', className)} aria-labelledby={id ? `${id}-title` : undefined}>
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <h2 id={id ? `${id}-title` : undefined} className="text-lg">
            {title}
          </h2>
          {subtitle && <p className="mt-0.5 text-sm text-text-muted">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
