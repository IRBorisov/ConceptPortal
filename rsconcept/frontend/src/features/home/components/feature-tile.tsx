import { Link } from 'react-router';

import { cn } from '@/components/utils';

interface FeatureTileProps {
  to: string;
  icon: React.ReactNode;
  title: string;
  description: string;
  accentClass: string;
}

export function FeatureTile({ to, icon, title, description, accentClass }: FeatureTileProps) {
  return (
    <Link
      itemProp='itemListElement'
      to={to}
      className={cn(
        'group flex items-start gap-4 p-5 rounded-2xl border border-foreground/10 shadow-sm',
        'bg-card/85 bg-linear-to-br to-transparent to-75% backdrop-blur-sm',
        'hover:border-current/50 hover:shadow-md focus-outline motion-safe:transition-[border-color,box-shadow] duration-fade',
        accentClass
      )}
    >
      <span
        aria-hidden
        className='flex size-11 shrink-0 items-center justify-center rounded-xl bg-card/80 shadow-sm motion-safe:transition-colors motion-safe:duration-200 group-hover:bg-current/10 group-focus-visible:bg-current/10'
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
