import { Link } from 'react-router';

import { cn } from '@/components/utils';
import { globalIDs } from '@/utils/constants';

type CtaVariant = 'default' | 'primary';

interface CtaButtonProps {
  to: string;
  text: string;
  icon: React.ReactNode;
  variant?: CtaVariant;
  title?: string;
  className?: string;
}

export function CtaButton({ to, text, variant = 'default', icon, title, className }: CtaButtonProps) {
  return (
    <Link
      to={to}
      aria-description={title}
      data-tooltip-id={title ? globalIDs.tooltip : undefined}
      data-tooltip-content={title}
      className={cn(
        'inline-flex min-h-[44px] items-center justify-center gap-2 px-4 py-3 rounded-2xl border-2 sm:min-w-40 md:min-w-44 shadow-sm',
        'text-[15px] font-medium focus-outline motion-safe:transition-colors motion-safe:duration-200',
        variant === 'primary'
          ? 'max-sm:w-full border-accent-green bg-accent-green/30 text-foreground hover:bg-accent-green/45 dark:text-accent-green-foreground'
          : 'max-sm:grow bg-accent-blue/20 border-accent-blue text-foreground hover:bg-accent-blue/40 dark:text-accent-blue-foreground',
        className
      )}
    >
      {icon}
      <span>{text}</span>
    </Link>
  );
}
