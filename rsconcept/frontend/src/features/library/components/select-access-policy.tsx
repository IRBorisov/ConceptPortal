'use client';

import { useTx } from '@/i18n';
import { AccessPolicy } from '@rsconcept/domain/library';

import { MiniButton } from '@/components/control';
import { Dropdown, DropdownButton, useDropdown } from '@/components/dropdown';
import { type Styling } from '@/components/props';
import { cn } from '@/components/utils';
import { prefixes } from '@/utils/constants';

import { describeAccessPolicy, labelAccessPolicy } from '../labels';

import { IconAccessPolicy } from './icon-access-policy';

interface SelectAccessPolicyProps extends Styling {
  value: AccessPolicy;
  onChange: (value: AccessPolicy) => void;

  disabled?: boolean;
  /** Overrides the default access-policy tooltip (e.g. unsaved-form hint). */
  title?: string;
  stretchLeft?: boolean;
}

export function SelectAccessPolicy({
  value,
  disabled,
  title,
  className,
  stretchLeft,
  onChange,
  ...restProps
}: SelectAccessPolicyProps) {
  const tx = useTx();
  const { elementRef, handleBlur, isOpen, toggle, hide } = useDropdown();

  function handleChange(newValue: AccessPolicy) {
    hide();
    if (newValue !== value) {
      onChange(newValue);
    }
  }

  return (
    <div ref={elementRef} onBlur={handleBlur} className={cn('relative', className)} {...restProps}>
      <MiniButton
        tabIndex={0}
        title={title ?? `${tx('tx.lib.access')}${tx('tx.general.colon')}${labelAccessPolicy(value)}`}
        hideTitle={isOpen}
        className='inline-flex h-full items-center gap-1 whitespace-nowrap px-1'
        icon={
          <>
            <IconAccessPolicy value={value} size='1.25rem' />
            <span className='text-xs'>{labelAccessPolicy(value)}</span>
          </>
        }
        onClick={toggle}
        disabled={disabled}
      />
      <Dropdown isOpen={isOpen} stretchLeft={stretchLeft} margin='mt-1'>
        {Object.values(AccessPolicy).map((item, index) => (
          <DropdownButton
            key={`${prefixes.policy_list}${index}`}
            text={labelAccessPolicy(item)}
            title={describeAccessPolicy(item)}
            icon={<IconAccessPolicy value={item} size='1rem' />}
            onClick={() => handleChange(item)}
          />
        ))}
      </Dropdown>
    </div>
  );
}
