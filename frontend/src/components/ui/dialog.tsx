'use client';
import * as React from 'react';
import * as D from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

export function DialogContent({
  title,
  description,
  children,
  className,
  side,
  closeLabel = 'Close',
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  side?: 'left' | 'right' | 'bottom';
  closeLabel?: string;
}) {
  const pos =
    side === 'left'
      ? 'left-0 top-0 h-full w-[88vw] max-w-sm rounded-none data-[state=open]:slide-in-from-left'
      : side === 'right'
        ? 'right-0 top-0 h-full w-[92vw] max-w-md rounded-none data-[state=open]:slide-in-from-right'
        : side === 'bottom'
          ? 'bottom-0 left-0 max-h-[88vh] w-full rounded-t-card data-[state=open]:slide-in-from-bottom'
          : 'left-1/2 top-1/2 max-h-[90vh] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-card data-[state=open]:zoom-in-95';
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-navy/40 data-[state=open]:duration-200 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
      <D.Content
        className={cn(
          'fixed z-50 flex flex-col overflow-hidden border border-border bg-card shadow-overlay data-[state=open]:duration-200 data-[state=open]:animate-in data-[state=open]:fade-in-0',
          pos,
          className,
        )}
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <D.Title className="text-md font-bold">{title}</D.Title>
            {description ? (
              <D.Description className="mt-0.5 text-sm text-text-muted">{description}</D.Description>
            ) : (
              <D.Description className="sr-only">{title}</D.Description>
            )}
          </div>
          <D.Close className="rounded-ctl p-2 text-text-muted hover:bg-fill-subtle" aria-label={closeLabel}>
            <X className="size-4" />
          </D.Close>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </D.Content>
    </D.Portal>
  );
}
