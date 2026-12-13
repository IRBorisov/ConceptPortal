'use client';

import { useTx } from '@/i18n';

import { IconPin, IconUnpin } from '@/components/icons';
import { cn } from '@/components/utils';
import { useAppLayoutStore } from '@/stores/app-layout';
import { globalIDs } from '@/utils/constants';

export function ToggleNavigation() {
  const tx = useTx();
  const noNavigation = useAppLayoutStore(state => state.noNavigation);
  const toggleNoNavigation = useAppLayoutStore(state => state.toggleNoNavigation);
  const label = noNavigation ? tx('tx.shell.visibility.show') : tx('tx.shell.visibility.hide');
  const Icon = noNavigation ? IconUnpin : IconPin;

  return (
    <button
      type='button'
      className={cn(
        'absolute right-1 top-1 z-navigation size-8 cursor-pointer place-items-center rounded-lg',
        'text-muted-foreground hover:bg-accent-blue/30 hover:text-foreground focus-outline',
        noNavigation ? 'grid bg-background shadow-sm' : 'hidden sm:grid'
      )}
      onClick={toggleNoNavigation}
      data-tooltip-id={globalIDs.tooltip}
      data-tooltip-content={label}
      aria-label={label}
    >
      <Icon size='16px' />
    </button>
  );
}
