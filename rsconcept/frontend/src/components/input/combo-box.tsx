'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronDownIcon } from 'lucide-react';

import { useTx } from '@/i18n';

import { IconRemove } from '@/components/icons';
import { useValueTooltipAnchor } from '@/hooks/use-value-tooltip-anchor';

import { type Styling } from '../props';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '../ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { cn } from '../utils';

interface ComboBoxProps<Option> extends Styling, Pick<React.AriaAttributes, 'aria-label'> {
  /** Id of the trigger button. */
  id?: string;

  /** Options to choose from. */
  items?: readonly Option[];

  /** Currently selected option, or `null` when empty. */
  value: Option | null;

  /** Called when the selection changes. */
  onChange: (newValue: Option | null) => void;

  /** Stable string key for each option. */
  idFunc: (item: Option) => string;

  /** Label shown in the trigger when an option is selected. */
  labelValueFunc: (item: Option) => string;

  /** Label shown for each option in the dropdown list. */
  labelOptionFunc: (item: Option) => string;

  /** Placeholder text when no value is selected. */
  placeholder?: string;

  /** Hides the trigger while closed (popover can still open programmatically). */
  hidden?: boolean;

  /** Renders the trigger without a border. */
  noBorder?: boolean;

  /** Shows a clear button to reset the value to `null`. */
  clearable?: boolean;

  /** Disables the search input inside the dropdown. */
  noSearch?: boolean;
}

/**
 * Displays a combo-select component.
 */
export function ComboBox<Option>({
  'aria-label': ariaLabel,
  id,
  items,
  value,
  onChange,
  labelValueFunc,
  labelOptionFunc,
  idFunc,
  noBorder,
  placeholder,
  className,
  style,
  hidden,
  clearable,
  noSearch
}: ComboBoxProps<Option>) {
  const tx = useTx();
  const [open, setOpen] = useState(false);
  const [popoverWidth, setPopoverWidth] = useState<number | undefined>(undefined);
  const [isLabelTruncated, setIsLabelTruncated] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const labelText = value ? labelValueFunc(value) : (placeholder ?? '');
  const tooltipAnchor = useValueTooltipAnchor(isLabelTruncated && value ? labelText : null);

  useLayoutEffect(() => {
    function updateTruncation() {
      const el = labelRef.current;
      setIsLabelTruncated(!!el && el.scrollWidth > el.clientWidth);
    }

    updateTruncation();

    const el = labelRef.current;
    if (!el || typeof ResizeObserver === 'undefined') {
      return;
    }

    const observer = new ResizeObserver(updateTruncation);
    observer.observe(el);
    return function disconnectLabelObserver() {
      observer.disconnect();
    };
  }, [labelText, className, style]);

  function handleOpenChange(isOpen: boolean) {
    setOpen(isOpen);
    if (isOpen && triggerRef.current) {
      setPopoverWidth(triggerRef.current.offsetWidth);
    }
  }

  function handleChangeValue(newValue: Option | null) {
    onChange(newValue);
    setOpen(false);
  }

  function handleClear(event: React.MouseEvent<SVGElement>) {
    event.stopPropagation();
    handleChangeValue(null);
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        render={
          <button
            type='button'
            id={id}
            ref={triggerRef}
            role='combobox'
            aria-label={ariaLabel}
            aria-expanded={open}
            className={cn(
              'relative',
              'flex gap-2 px-3 py-2 items-center justify-between',
              'bg-input disabled:opacity-50',
              'cursor-pointer disabled:cursor-auto',
              'whitespace-nowrap',
              'focus-outline',
              open && 'cursor-auto',
              !noBorder && 'border',
              noBorder && 'rounded-md',
              !value && 'text-muted-foreground',
              className
            )}
            style={style}
            hidden={hidden && !open}
          >
            <span ref={labelRef} className='min-w-0 flex-1 truncate' {...tooltipAnchor}>
              {value ? labelText : placeholder}
            </span>
            <ChevronDownIcon
              className={cn(
                'shrink-0 text-muted-foreground cc-hover-pulse hover:text-primary',
                clearable && !!value && 'opacity-0'
              )}
            />
            {clearable && !!value ? (
              <IconRemove
                tabIndex={-1}
                size='1rem'
                className='cc-remove cc-hover-pulse absolute pointer-events-auto right-3'
                onClick={handleClear}
              />
            ) : null}
          </button>
        }
      />
      <PopoverContent sideOffset={-1} className='p-0' style={{ width: popoverWidth }}>
        <Command>
          {!noSearch ? <CommandInput placeholder={tx('tx.general.search') + '...'} className='h-9' /> : null}
          <CommandList>
            <CommandEmpty>{tx('tx.list.empty')}</CommandEmpty>
            <CommandGroup>
              {items?.map(item => (
                <CommandItem
                  key={idFunc(item)}
                  value={labelOptionFunc(item)}
                  onSelect={() => handleChangeValue(item)}
                  className={cn('wrap-anywhere', value === item && 'bg-selected text-selected-foreground')}
                >
                  {labelOptionFunc(item)}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
