'use client';

import { type Constituenta } from '@rsconcept/domain/library';

import { isManagedConstituenta } from '@/features/rsform/utils/constituent-editing';

import { cn } from '@/components/utils';
import { globalIDs } from '@/utils/constants';

import { colorBgBadge, colorFgCstStatus } from '../colors';
import { useCstTooltipStore } from '../stores/cst-tooltip';

interface BadgeConstituentaProps {
  /** Prefix for tooltip ID. */
  prefixID?: string;

  /** Constituenta to display. */
  value: Constituenta;
}

/**
 * Displays a badge with a constituenta alias and information tooltip.
 */
export function BadgeConstituenta({ value, prefixID }: BadgeConstituentaProps) {
  const setActiveCst = useCstTooltipStore(state => state.setActiveCst);

  return (
    <span
      id={prefixID ? `${prefixID}${value.id}` : undefined}
      className={cn(
        'block w-12 shrink-0',
        'px-1 text-center border rounded-lg',
        'font-medium whitespace-nowrap',
        isManagedConstituenta(value) && 'border-dashed',
        value.crucial && 'shadow-[inset_0_1px_3px_0,inset_0_-1px_3px_0]',
        colorBgBadge(value)
      )}
      style={{
        borderColor: colorFgCstStatus(value.status),
        color: colorFgCstStatus(value.status)
      }}
      data-tooltip-id={globalIDs.constituenta_tooltip}
      onMouseEnter={() => setActiveCst(value)}
    >
      {value.alias}
    </span>
  );
}
