import { type Styling } from '@/components/props';
import { cn } from '@/components/utils';
import { globalIDs } from '@/utils/constants';

interface NavigationButtonProps extends Styling {
  text?: string;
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
        'flex h-[30px] min-w-[34px] sm:h-8 items-center justify-center gap-2 rounded-lg lg:px-2.5',
        'cursor-pointer whitespace-nowrap font-main font-medium text-sm',
        'transition-colors duration-move ease-(--ease-bezier) focus-outline',
        primary
          ? 'border border-[#59c883] bg-[#bcf4d5] text-[#065833] hover:bg-[#a2edc5] dark:bg-[#104d39] dark:text-[#adf6cc] dark:hover:bg-[#196246]'
          : 'text-foreground/75 hover:bg-accent-blue/30 hover:text-foreground aria-expanded:bg-accent-blue/40',
        current && 'bg-accent-blue/60 text-accent-blue-foreground hover:bg-accent-blue/60',
        className
      )}
      style={style}
    >
      {icon}
      {text ? <span className={icon ? 'hidden lg:inline' : undefined}>{text}</span> : null}
    </button>
  );
}
