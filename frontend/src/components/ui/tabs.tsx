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
export function TabsTrigger({ className, ...p }: T.TabsTriggerProps) {
  return (
    <T.Trigger
      className={cn(
        'whitespace-nowrap rounded-[5px] px-3 py-1.5 text-sm font-semibold text-text-muted transition-colors hover:text-text data-[state=active]:bg-primary-tint data-[state=active]:text-primary-on-tint max-md:min-h-[40px]',
        className,
      )}
      {...p}
    />
  );
}
export const TabsContent = ({ className, ...p }: T.TabsContentProps) => (
  <T.Content className={cn('mt-4 focus-visible:outline-none', className)} {...p} />
);
