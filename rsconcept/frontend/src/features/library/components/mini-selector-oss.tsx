'use client';

import { useTx } from '@/i18n';
import { type LibraryItemReference } from '@rsconcept/domain/library';

import { MiniButton } from '@/components/control';
import { Dropdown, DropdownButton, useDropdown } from '@/components/dropdown';
import { IconOSS } from '@/components/icons';
import { Label } from '@/components/input';
import { type Styling } from '@/components/props';
import { cn } from '@/components/utils';
import { prefixes } from '@/utils/constants';

interface MiniSelectorOSSProps extends Styling {
  items: LibraryItemReference[];
  tabIndex?: number;
  title?: string;
  icon?: React.ReactElement;
  onSelect: (event: React.MouseEvent<HTMLElement>, newValue: LibraryItemReference) => void;
}

export function MiniSelectorOSS({
  items,
  onSelect,
  className,
  title,
  icon,
  tabIndex,
  ...restProps
}: MiniSelectorOSSProps) {
  const { elementRef: ossRef, isOpen: isOssOpen, toggle: toggleOss, handleBlur: handleOssBlur } = useDropdown();
  const tx = useTx();

  function onToggle(event: React.MouseEvent<HTMLElement>) {
    if (items.length > 1) {
      toggleOss();
    } else {
      onSelect(event, items[0]);
    }
  }

  return (
    <div ref={ossRef} onBlur={handleOssBlur} className={cn('relative flex items-center', className)} {...restProps}>
      <MiniButton
        title={title ?? tx('tx.oss.plural')}
        icon={icon ?? <IconOSS size='1.25rem' className='icon-primary' />}
        hideTitle={isOssOpen}
        tabIndex={tabIndex}
        className='focus-outline'
        onClick={onToggle}
      />
      {items.length > 1 ? (
        <Dropdown isOpen={isOssOpen} margin='mt-1'>
          <Label text={tx('tx.oss.list')} className='border-b px-3 py-1' />
          {items.map((reference, index) => (
            <DropdownButton
              key={`${prefixes.oss_list}${index}`}
              text={reference.alias}
              className='min-w-20'
              onClick={event => onSelect(event, reference)}
            />
          ))}
        </Dropdown>
      ) : null}
    </div>
  );
}
