import { globalIDs } from '@/utils/constants';

import { type Button as ButtonStyle } from '../props';
import { cn } from '../utils';

interface TextButtonProps extends ButtonStyle {
  /** Text to display second. */
  text: string;
}

/**
 * Customizable `button` with text, transparent background and no additional styling.
 */
export function TextButton({ text, title, hideTitle, className, tabIndex, ...restProps }: TextButtonProps) {
  return (
    <button
      type='button'
      tabIndex={tabIndex ?? -1}
      className={cn(
        'cc-label cc-hover-underline',
        'font-medium text-primary select-none disabled:text-foreground',
        'cursor-pointer disabled:cursor-default',
        'focus-outline rounded-sm whitespace-nowrap',
        className
      )}
      data-tooltip-id={!!title ? globalIDs.tooltip : undefined}
      data-tooltip-content={title}
      data-tooltip-hidden={hideTitle}
      aria-label={!text ? title : undefined}
      {...restProps}
    >
      {text}
    </button>
  );
}
