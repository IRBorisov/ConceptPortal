'use client';

import { useTx } from '@/i18n';
import { LibraryItemType } from '@rsconcept/domain/library';

import { IconOSS, IconRSForm, IconRSModel } from '@/components/icons';
import { cn } from '@/components/utils';
import { globalIDs } from '@/utils/constants';

interface SchemaTitleProps {
  itemType: LibraryItemType;
  title: string;
  archiveVersionLabel?: string;
}

function ItemIcon({ itemType, className }: { itemType: LibraryItemType; className?: string }) {
  switch (itemType) {
    case LibraryItemType.RSFORM:
      return <IconRSForm size='1.5rem' className={className} />;
    case LibraryItemType.OSS:
      return <IconOSS size='1.5rem' className={className} />;
    case LibraryItemType.RSMODEL:
      return <IconRSModel size='1.5rem' className={className} />;
  }
}

export function CurrentTitle({ itemType, title, archiveVersionLabel }: SchemaTitleProps) {
  const tx = useTx();
  const tooltipText = archiveVersionLabel
    ? tx('tx.shell.activeItem.archive.hint', { title, version: archiveVersionLabel })
    : title;

  return (
    <div
      tabIndex={0}
      className={cn(
        'cc-fade-in relative min-w-0 max-w-fit mx-auto rounded-md focus-outline',
        'flex items-center gap-2',
        'text-foreground/80'
      )}
      aria-label={archiveVersionLabel ? tooltipText : tx('tx.shell.activeItem.hint')}
      data-tooltip-id={globalIDs.tooltip}
      data-tooltip-content={tooltipText}
    >
      <ItemIcon itemType={itemType} className='shrink-0' />
      {archiveVersionLabel ? (
        <span className='max-w-2/5 shrink-0 rounded-md bg-accent-orange/20 px-2 py-1 text-sm font-medium text-accent-orange-foreground truncate'>
          {archiveVersionLabel}
        </span>
      ) : null}
      <span className='text-[12px] sm:text-sm font-medium truncate'>{title}</span>
    </div>
  );
}
