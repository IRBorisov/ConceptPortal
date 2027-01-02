import { globalIDs } from '@/utils/constants';

import { type Button } from '../props';
import { cn } from '../utils';

interface MiniButtonProps extends Button {
  /** Button type. */
  type?: 'button' | 'submit';

  /** Icon to display in the button. */
  icon: React.ReactNode;

  /** Optional visible label shown beside the icon from the medium breakpoint. */
  caption?: string;

  /** Disable hover effect. */
  noHover?: boolean;

  /** Disable padding. */
  noPadding?: boolean;
}

/**
 * Displays small transparent button with an icon.
 */
export function MiniButton({
  icon,
  caption,
  noHover,
  noPadding,
  tabIndex,
  title,

  hideTitle,
  type = 'button',
  className,
  ...restProps
}: MiniButtonProps) {
  return (
    <button
      type={type}
      tabIndex={tabIndex ?? -1}
      className={cn(
        'rounded-lg',
        'text-muted-foreground cc-animate-color',
        'cursor-pointer disabled:cursor-auto disabled:opacity-75',
        (tabIndex == null || tabIndex === -1) && 'outline-hidden',
        tabIndex != null && tabIndex !== -1 && 'focus-outline',
        !noHover && 'cc-hover-pulse',
        !noPadding && 'p-1',
        caption && 'inline-flex items-center',
        className
      )}
      data-tooltip-id={!!title ? globalIDs.tooltip : undefined}
      data-tooltip-content={title}
      data-tooltip-hidden={hideTitle}
      aria-label={title}
      {...restProps}
    >
      {icon}
      {caption ? <span className='hidden 2xl:inline text-xs ml-1'>{caption}</span> : null}
    </button>
  );
}
