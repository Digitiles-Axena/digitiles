'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { AlertCircle } from 'lucide-react';
import { Label } from './input';
import { cn } from '@/lib/utils';

/** Form field wrapper: label, hint, translated validation error (keys under validation.*), aria wiring. */
export function Field({
  id,
  label,
  hint,
  error,
  required,
  className,
  children,
}: {
  id: string;
  label: React.ReactNode;
  hint?: React.ReactNode;
  error?: string;
  required?: boolean;
  className?: string;
  children: React.ReactElement<{ id?: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }>;
}) {
  const t = useTranslations();
  const errId = `${id}-error`;
  const hintId = `${id}-hint`;
  const msg = error ? (error.startsWith('validation.') ? t(error as 'validation.required') : error) : null;
  return (
    <div className={cn('space-y-1', className)}>
      <Label htmlFor={id}>
        {label}
        {required && (
          <span className="text-danger" aria-hidden>
            {' '}
            *
          </span>
        )}
      </Label>
      {React.cloneElement(children, {
        id,
        'aria-invalid': !!error || undefined,
        'aria-describedby': [hint ? hintId : '', error ? errId : ''].filter(Boolean).join(' ') || undefined,
      })}
      {hint && !msg && (
        <p id={hintId} className="text-sm text-text-muted">
          {hint}
        </p>
      )}
      {msg && (
        <p id={errId} role="alert" className="flex items-center gap-1 text-sm text-danger">
          <AlertCircle className="size-3.5" aria-hidden />
          {msg}
        </p>
      )}
    </div>
  );
}
