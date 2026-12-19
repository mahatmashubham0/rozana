import { cn } from '@/lib/utils';
import type { ComponentProps } from 'react';
export function Input({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input
      data-slot="input"
      className={cn(
        'w-full min-w-0 rounded-xl border border-[#d4e0dc] bg-white px-4 py-3 text-base placeholder:text-[#81918e] shadow-xs outline-none transition focus:border-primary focus:ring-3 focus:ring-primary/10 disabled:opacity-60 md:text-sm',
        className,
      )}
      {...props}
    />
  );
}
