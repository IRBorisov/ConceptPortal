import { type ComponentProps } from 'react';
import { ChevronDownIcon } from 'lucide-react';

import { cn } from '../utils';

/** Shared indicator for single and multiple selection triggers. */
export function SelectChevron({ className, ...props }: ComponentProps<typeof ChevronDownIcon>) {
  return (
    <ChevronDownIcon
      {...props}
      className={cn('size-4 shrink-0 text-muted-foreground cc-hover-pulse hover:text-primary', className)}
    />
  );
}
