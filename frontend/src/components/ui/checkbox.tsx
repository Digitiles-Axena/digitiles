'use client';
import * as React from 'react';
import * as C from '@radix-ui/react-checkbox';
import * as S from '@radix-ui/react-switch';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export const Checkbox = React.forwardRef<HTMLButtonElement, C.CheckboxProps>(
  ({ className, ...props }, ref) => (
    <C.Root
      ref={ref}
      className={cn(
        'grid size-5 shrink-0 place-items-center rounded-[5px] border border-border bg-card data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-fg',
        className,
      )}
      {...props}
    >
      <C.Indicator>
        <Check className="size-3.5" strokeWidth={3} />
      </C.Indicator>
    </C.Root>
  ),
);
Checkbox.displayName = 'Checkbox';

export const Switch = React.forwardRef<HTMLButtonElement, S.SwitchProps>(({ className, ...props }, ref) => (
  <S.Root
    ref={ref}
    className={cn(
      'relative h-6 w-11 shrink-0 rounded-pill bg-border transition-colors data-[state=checked]:bg-primary',
      className,
    )}
    {...props}
  >
    <S.Thumb className="block size-5 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[22px]" />
  </S.Root>
));
Switch.displayName = 'Switch';
