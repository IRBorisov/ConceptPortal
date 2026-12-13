'use client';

import { useLayoutEffect } from 'react';

import { useTx } from '@/i18n';

import { IconPin, IconUnpin } from '@/components/icons';
import { cn } from '@/components/utils';
import { useWindowSize } from '@/hooks/use-window-size';
import { useAppLayoutStore } from '@/stores/app-layout';
import { globalIDs } from '@/utils/constants';

export function ToggleNavigation() {
  const tx = useTx();
  const { isSmall } = useWindowSize();
  const noNavigation = useAppLayoutStore(state => state.noNavigation);
  const toggleNoNavigation = useAppLayoutStore(state => state.toggleNoNavigation);
  const label = noNavigation ? tx('tx.shell.visibility.show') : tx('tx.shell.visibility.hide');
  const Icon = noNavigation ? IconUnpin : IconPin;

  useLayoutEffect(
    function restoreNavigationOnMobile() {
      if (isSmall && noNavigation) useAppLayoutStore.setState({ noNavigation: false });
    },
    [isSmall, noNavigation]
  );

  return (
    <button
      type='button'
      className={cn(
        'absolute right-1 top-1 z-navigation hidden sm:grid size-8 cursor-pointer place-items-center rounded-lg',
        'text-muted-foreground hover:bg-accent-blue/30 hover:text-foreground focus-outline',
        noNavigation && 'bg-background shadow-sm'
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
