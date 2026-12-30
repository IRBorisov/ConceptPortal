'use client';

import { LocationHead } from '@rsconcept/domain/library';

import { SelectorButton } from '@/components/control';
import { Dropdown, DropdownButton, useDropdown } from '@/components/dropdown';
import { type Styling } from '@/components/props';
import { cn } from '@/components/utils';
import { prefixes } from '@/utils/constants';

import { describeLocationHead, labelLocationHead, labelLocationHeadCode } from '../labels';

import { IconLocationHead } from './icon-location-head';

interface SelectLocationHeadProps extends Styling {
  value: LocationHead;
  onChange: (newValue: LocationHead) => void;
  /** Location heads omitted from the dropdown (e.g. restricted roots). */
  excluded?: LocationHead[];
}

/** Dropdown to choose a library location head (`/U`, `/S`, `/L`, `/P`). */
export function SelectLocationHead({
  value,
  excluded = [],
  onChange,
  className,
  ...restProps
}: SelectLocationHeadProps) {
  const { elementRef, handleBlur, isOpen, toggle, hide } = useDropdown();

  function handleChange(newValue: LocationHead) {
    hide();
    onChange(newValue);
  }

  return (
    <div
      ref={elementRef} //
      onBlur={handleBlur}
      className={cn('text-right relative', className)}
      {...restProps}
    >
      <SelectorButton
        title={`${labelLocationHeadCode(value)}. ${describeLocationHead(value)}`}
        hideTitle={isOpen}
        className='h-full'
        icon={<IconLocationHead value={value} size='1rem' />}
        text={labelLocationHead(value)}
        onClick={toggle}
      />

      <Dropdown isOpen={isOpen} stretchLeft margin='mt-2'>
        {Object.values(LocationHead)
          .filter(head => !excluded.includes(head))
          .map((head, index) => {
            return (
              <DropdownButton
                key={`${prefixes.location_head_list}${index}`}
                text={labelLocationHead(head)}
                title={`${labelLocationHeadCode(head)}. ${describeLocationHead(head)}`}
                onClick={() => handleChange(head)}
                icon={<IconLocationHead value={head} size='1rem' />}
              />
            );
          })}
      </Dropdown>
    </div>
  );
}
