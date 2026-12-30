import { type Styling } from '@/components/props';
import { cn } from '@/components/utils';
import { globalIDs } from '@/utils/constants';

interface NavigationButtonProps extends Styling {
  text?: string;
  /** Show `text` only inside the open phone navigation panel. */
  phoneLabel?: boolean;
  primary?: boolean;
  current?: boolean;
  title?: string;
  hideTitle?: boolean;
  icon?: React.ReactNode;
  onClick?: (event: React.MouseEvent<Element>) => void;
}

type NavigationButtonDomProps = Pick<
  React.ComponentProps<'button'>,
  'ref' | 'aria-controls' | 'aria-expanded' | 'aria-haspopup'
>;

export function NavigationButton({
  ref,
  icon,
  primary,
  current,
  title,
  hideTitle,
  className,
  style,
  onClick,
  text,
  phoneLabel,
  'aria-controls': ariaControls,
  'aria-expanded': ariaExpanded,
  'aria-haspopup': ariaHasPopup
}: NavigationButtonProps & NavigationButtonDomProps) {
  return (
    <button
      ref={ref}
      type='button'
      aria-label={title ?? text}
      aria-current={current ? 'page' : undefined}
      aria-controls={ariaControls}
      aria-expanded={ariaExpanded}
      aria-haspopup={ariaHasPopup}
      data-tooltip-id={title || text ? globalIDs.tooltip : undefined}
      data-tooltip-hidden={hideTitle}
      data-tooltip-content={title ?? text}
      onClick={onClick}
      className={cn(
        'flex h-10 min-w-10 md:h-9 md:min-w-9 items-center justify-center gap-2 rounded-lg lg:px-2.5',
        'cursor-pointer whitespace-nowrap font-main font-medium text-sm',
        'transition-colors duration-move ease-(--ease-bezier) focus-outline',
        primary
          ? 'border border-accent-green bg-accent-green/30 text-accent-green-foreground hover:bg-accent-green/45'
          : 'text-foreground/75 hover:bg-accent-blue/30 hover:text-foreground aria-expanded:bg-accent-blue/40',
        current && 'bg-accent-blue/60 text-accent-blue-foreground hover:bg-accent-blue/60',
        className
      )}
      style={style}
    >
      {icon}
      {text ? (
        <span
          className={
            phoneLabel
              ? 'hidden [[data-nav-labels]_&]:inline'
              : icon
                ? 'hidden md:inline [[data-nav-labels]_&]:inline'
                : undefined
          }
        >
          {text}
        </span>
      ) : null}
    </button>
  );
}
