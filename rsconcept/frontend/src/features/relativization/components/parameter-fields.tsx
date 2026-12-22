import { useEffect, useRef, useState } from 'react';

import { useTx } from '@/i18n';
import { type Constituenta, CstType } from '@rsconcept/domain/library';

import { SelectConstituenta } from '@/features/rsform/components/select-constituenta';

import { TextButton } from '@/components/control/text-button';
import { Checkbox, Label, TextArea, TextInput } from '@/components/input';
import { SelectChevron } from '@/components/input/select-chevron';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/components/utils';
import { NoData } from '@/components/view';
import { limits } from '@/utils/constants';

const kernelTypes = new Set<CstType>([CstType.BASE, CstType.CONSTANT, CstType.STRUCTURED]);
const fieldRowClassName = 'grid grid-cols-1 items-start gap-3 @lg/modal:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]';

export function getRelativizationExclusions(items: readonly Constituenta[], target: Constituenta | null) {
  return items.filter(item => item.id !== target?.id && kernelTypes.has(item.cst_type));
}

interface ParameterFieldsProps {
  targets: Constituenta[];
  target: Constituenta | null;
  onTargetChange: (target: Constituenta | null) => void;
  contextName: string;
  maxContextLength?: number;
  onContextNameChange: (name: string) => void;
  exclusions: Constituenta[];
  excludedIDs: number[];
  onExcludedChange: (id: number, checked: boolean) => void;
}

export function RelativizationParameterFields({
  targets,
  target,
  onTargetChange,
  contextName,
  maxContextLength = limits.len_title,
  onContextNameChange,
  exclusions,
  excludedIDs,
  onExcludedChange
}: ParameterFieldsProps) {
  const tx = useTx();
  const fields = useRef<HTMLDivElement>(null);
  useEffect(function focusTargetField() {
    fields.current?.querySelector<HTMLButtonElement>('#relativization_target')?.focus();
  }, []);
  const excluded = exclusions.filter(item => excludedIDs.includes(item.id));
  const excludedLabel = tx('tx.oss.relativization.excluded');
  const targetLabel = tx('tx.oss.relativization.target.focus');
  const contextLabel = tx('tx.oss.relativization.context.name');
  if (!targets.length) {
    return <NoData className='text-sm text-foreground/75'>{tx('tx.oss.relativization.target.empty')}</NoData>;
  }
  return (
    <>
      <div ref={fields} className={fieldRowClassName}>
        <Label text={targetLabel} htmlFor='relativization_target' className='sr-only' />
        <SelectConstituenta
          id='relativization_target'
          className='h-9 w-full min-w-0 text-left [&_svg]:size-4'
          items={targets}
          placeholder={targetLabel}
          value={target}
          onChange={onTargetChange}
        />
        <TextInput
          id='relativization_context'
          aria-label={contextLabel}
          required
          placeholder={contextLabel}
          value={contextName}
          maxLength={maxContextLength}
          onChange={event => onContextNameChange(event.target.value)}
        />
      </div>
      {exclusions.length > 0 ? (
        <Popover>
          <PopoverTrigger
            className={cn(
              'flex h-9 min-w-0 cursor-pointer items-center gap-2 border bg-input px-3 text-left focus-outline',
              !excluded.length && 'text-muted-foreground'
            )}
          >
            <span className='truncate @lg/modal:shrink-0'>{excludedLabel}</span>
            {excluded.length ? <span className='tabular-nums'>({excluded.length})</span> : null}
            <span className='ml-auto hidden truncate text-sm text-muted-foreground @lg/modal:block'>
              {excluded.map(item => item.alias).join(', ')}
            </span>
            <SelectChevron className='ml-auto @lg/modal:ml-0' />
          </PopoverTrigger>
          <PopoverContent
            aria-label={excludedLabel}
            className='grid max-h-[min(16rem,var(--available-height))] w-(--anchor-width) overflow-y-auto p-1'
          >
            {exclusions.map(item => {
              const checked = excludedIDs.includes(item.id);
              return (
                <Checkbox
                  key={item.id}
                  role='checkbox'
                  aria-checked={checked}
                  className={cn(
                    'min-w-0 rounded-sm px-2 py-1.5 hover:bg-accent hover:text-accent-foreground',
                    '[&>div]:shrink-0 [&>span]:wrap-anywhere [&>span]:whitespace-normal'
                  )}
                  label={[item.alias, item.term_resolved].filter(Boolean).join(' — ')}
                  value={checked}
                  onChange={value => onExcludedChange(item.id, value)}
                />
              );
            })}
          </PopoverContent>
        </Popover>
      ) : null}
    </>
  );
}

interface ResultFieldsProps extends React.PropsWithChildren {
  legend: string;
  title: string;
  onTitleChange: (name: string) => void;
  alias: string;
  onAliasChange: (alias: string) => void;
  aliasError?: string;
  description: string;
  onDescriptionChange: (description: string) => void;
}

export function RelativizationResultFields({
  legend,
  title,
  onTitleChange,
  alias,
  onAliasChange,
  aliasError,
  description,
  onDescriptionChange,
  children
}: ResultFieldsProps) {
  const tx = useTx();
  const [showDescription, setShowDescription] = useState(!!description);
  return (
    <fieldset data-tour='relativization-result' className='min-w-0 border-t border-border pt-3'>
      <legend className='pr-2 text-sm font-semibold'>{legend}</legend>
      <div className='grid gap-3'>
        <div className={fieldRowClassName}>
          <TextInput
            id='relativization_title'
            aria-label={tx('tx.lib.title')}
            aria-required
            placeholder={tx('tx.lib.title')}
            value={title}
            maxLength={limits.len_title}
            onChange={event => onTitleChange(event.target.value)}
          />
          <TextInput
            id='relativization_alias'
            aria-label={tx('tx.lib.alias')}
            aria-required
            placeholder={tx('tx.lib.alias')}
            value={alias}
            maxLength={limits.len_alias}
            error={aliasError}
            onChange={event => onAliasChange(event.target.value)}
          />
        </div>
        {children}
        {showDescription ? (
          <TextArea
            id='relativization_description'
            label={tx('tx.lib.description')}
            autoFocus={!description}
            value={description}
            maxLength={limits.len_description}
            rows={2}
            onChange={event => onDescriptionChange(event.target.value)}
          />
        ) : (
          <TextButton
            text={tx('tx.lib.description.add')}
            className='justify-self-start focus-frame'
            tabIndex={0}
            onClick={() => setShowDescription(true)}
          />
        )}
      </div>
    </fieldset>
  );
}
