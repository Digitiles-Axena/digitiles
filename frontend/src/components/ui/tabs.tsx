'use client';
import * as T from '@radix-ui/react-tabs';
import { cn } from '@/lib/utils';

export const Tabs = T.Root;
export function TabsList({ className, ...p }: T.TabsListProps) {
  return (
    <T.List
      className={cn(
        'inline-flex max-w-full gap-1 overflow-x-auto rounded-ctl border border-border bg-card p-1',
        className,
      )}
      {...p}
    />
  );
}
/**
 * Most tabs here are switches that change the content below them without a TabsContent panel. Radix would still
 * point aria-controls at a panel id that does not exist (an invalid ARIA reference), so it is left out unless
 * `hasPanel` says a TabsContent with the same value exists.
 */
export function TabsTrigger({
  className,
  hasPanel = false,
  ...p
}: T.TabsTriggerProps & { hasPanel?: boolean }) {
  return (
    <T.Trigger
      className={cn(
        'whitespace-nowrap rounded-[5px] px-3 py-1.5 text-sm font-semibold text-text-muted transition-colors hover:text-text data-[state=active]:bg-primary-tint data-[state=active]:text-primary-on-tint max-md:min-h-[40px]',
        className,
      )}
      {...p}
      {...(hasPanel ? {} : { 'aria-controls': undefined })}
    />
  );
}
export const TabsContent = ({ className, ...p }: T.TabsContentProps) => (
  <T.Content className={cn('mt-4 focus-visible:outline-none', className)} {...p} />
);
