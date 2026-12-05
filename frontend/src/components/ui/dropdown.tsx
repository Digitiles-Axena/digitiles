'use client';
import * as React from 'react';
import * as M from '@radix-ui/react-dropdown-menu';
import { cn } from '@/lib/utils';

export const Dropdown = M.Root;
export const DropdownTrigger = M.Trigger;
export function DropdownContent({ className, ...props }: M.DropdownMenuContentProps) {
  return (
    <M.Portal>
      <M.Content
        sideOffset={6}
        align="end"
        className={cn(
          'z-50 min-w-48 rounded-card border border-border bg-card p-1 shadow-overlay data-[state=open]:animate-in data-[state=open]:fade-in-0',
          className,
        )}
        {...props}
      />
    </M.Portal>
  );
}
export function DropdownItem({ className, ...props }: M.DropdownMenuItemProps) {
  return (
    <M.Item
      className={cn(
        'flex cursor-pointer items-center gap-2 rounded-ctl px-3 py-2 text-base outline-none data-[highlighted]:bg-fill-subtle data-[disabled]:opacity-50',
        className,
      )}
      {...props}
    />
  );
}
export const DropdownLabel = ({ className, ...p }: M.DropdownMenuLabelProps) => (
  <M.Label className={cn('px-3 py-1.5 text-xs font-semibold uppercase text-text-muted', className)} {...p} />
);
export const DropdownSeparator = () => <M.Separator className="my-1 h-px bg-border" />;
