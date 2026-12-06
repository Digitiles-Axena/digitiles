'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Eye, EyeOff } from 'lucide-react';
import { Logo } from '@/components/domain/logo';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

/** Password input with show/hide; forwards id/aria from Field to the real <input>. */
export const PasswordInput = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => {
    const t = useTranslations();
    const [show, setShow] = React.useState(false);
    return (
      <div className="relative">
        <Input
          ref={ref}
          type={show ? 'text' : 'password'}
          className={className ? `pr-11 ${className}` : 'pr-11'}
          {...props}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="absolute right-0 top-0"
          aria-label={show ? t('auth.hidePassword') : t('auth.showPassword')}
          aria-pressed={show}
          onClick={() => setShow((x) => !x)}
        >
          {show ? <EyeOff /> : <Eye />}
        </Button>
      </div>
    );
  },
);
PasswordInput.displayName = 'PasswordInput';

/** Only same-origin relative paths are accepted as `next` (open-redirect guard). */
export { safeNext } from '@/lib/redirect';

export function AuthCard({
  title,
  subtitle,
  children,
  footer,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="container flex min-h-[70vh] items-start justify-center py-8 md:items-center">
      <div className="w-full max-w-md">
        <div className="card p-6 md:p-8">
          <div className="mb-5 flex justify-center md:hidden">
            <Logo />
          </div>
          <h1 className="text-xl">{title}</h1>
          {subtitle && <p className="mt-1 text-base text-text-muted">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </div>
        {footer && <div className="mt-4 text-center text-base">{footer}</div>}
      </div>
    </div>
  );
}
