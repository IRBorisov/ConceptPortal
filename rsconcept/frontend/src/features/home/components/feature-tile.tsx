import { Link } from 'react-router';

import { cn } from '@/components/utils';

interface FeatureTileProps {
  to: string;
  icon: React.ReactNode;
  title: string;
  description: string;
  featured?: boolean;
}

export function FeatureTile({ to, icon, title, description, featured }: FeatureTileProps) {
  return (
    <Link
      itemProp='itemListElement'
      to={to}
      className={cn(
        'group flex items-start gap-4 p-5 rounded-2xl border focus-outline',
        featured
          ? 'border-accent-green bg-accent-green/15 sm:col-span-2 lg:col-span-1'
          : 'border-foreground/10 bg-card',
        'hover:border-foreground/40 motion-safe:transition-colors motion-safe:duration-200'
      )}
    >
      <span
        aria-hidden
        className='flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground'
      >
        {icon}
      </span>
      <div className='min-w-0 text-foreground'>
        <h3 className='text-[17px] leading-tight font-medium tracking-tight'>{title}</h3>
        <p className='mt-2 text-[14px] leading-relaxed text-foreground/75'>{description}</p>
      </div>
    </Link>
  );
}
