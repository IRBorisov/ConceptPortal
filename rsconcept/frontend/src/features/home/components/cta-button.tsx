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
          ? 'max-sm:w-full border-[#59c883] bg-[#bcf4d5] text-[#065833] hover:bg-[#a2edc5] dark:bg-[#104d39] dark:text-[#adf6cc] dark:hover:bg-[#196246]'
          : 'max-sm:grow bg-accent-blue/20 border-accent-blue text-[#154aa4] hover:bg-accent-blue/40 dark:text-[#d3e6ff]',
        className
      )}
    >
      {icon}
      <span>{text}</span>
    </Link>
  );
}
