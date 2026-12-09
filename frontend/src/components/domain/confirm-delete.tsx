'use client';
import * as React from 'react';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';

/** Small "are you sure?" dialog for destructive actions. Shows the backend's reason if the delete fails. */
export function ConfirmDelete({
  open,
  onOpenChange,
  title,
  message,
  error,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  message: React.ReactNode;
  error?: string | null;
  pending?: boolean;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={title}>
        <div className="space-y-4">
          {error && <Alert tone="error">{error}</Alert>}
          <p className="text-base">{message}</p>
          <div className="flex justify-end gap-2">
            <DialogClose asChild>
              <Button variant="secondary">Cancel</Button>
            </DialogClose>
            <Button variant="danger" loading={pending} onClick={onConfirm}>
              Delete
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
