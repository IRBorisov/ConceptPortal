'use client';

import { Suspense, useEffect, useEffectEvent, useState } from 'react';

import { useTx } from '@/i18n';
import { OperationType } from '@rsconcept/domain/library';

import { MiniButton } from '@/components/control';
import { IconClose } from '@/components/icons';
import { Loader } from '@/components/loader';
import { cn } from '@/components/utils';
import { useAppLayoutStore } from '@/stores/app-layout';
import { usePreferencesStore } from '@/stores/preferences';

import { InfoOperation } from '../../../../components/info-operation';
import { useOssEdit } from '../../oss-edit-context';

import { PlacementPanel } from './placement-panel';
import { type PlacementState } from './use-placement';
import { ViewSchema } from './view-schema';

interface SidePanelProps {
  placement: PlacementState;
  open: boolean;
  mounted: boolean;
}

export function SidePanel({ placement, open, mounted }: SidePanelProps) {
  const tx = useTx();
  const setToastBottom = useAppLayoutStore(state => state.setToastBottom);
  const onSetToastBottom = useEffectEvent(setToastBottom);
  const { isMutable } = useOssEdit();
  const { selectedOperation, analyzing } = placement;

  const closePanel = usePreferencesStore(state => state.toggleShowOssSidePanel);
  const [active, setActive] = useState<{ schema: number; item: number | null } | null>(null);
  const result = selectedOperation?.result;
  const currentID = active?.schema === result ? (active?.item ?? null) : null;
  function contents() {
    if (placement.target) setActive(placement.target);
    placement.select(null);
  }

  useEffect(
    function setToastPositionForSidePanel() {
      onSetToastBottom(open);
      return () => onSetToastBottom(false);
    },
    [open]
  );

  return (
    <aside
      inert={!open}
      className='cc-oss-panel absolute bottom-0 right-0 flex flex-col border-l bg-card cc-shadow-left max-md:border-t'
    >
      <div className='flex items-center border-b shrink-0 px-2 gap-2'>
        <button
          type='button'
          className={cn(
            'focus-outline px-2 h-10 text-sm border-b-2',
            !analyzing ? 'border-primary text-primary font-medium' : 'border-transparent text-muted-foreground'
          )}
          aria-pressed={!analyzing}
          onClick={contents}
        >
          {tx('tx.lib.contents')}
        </button>
        {result || analyzing ? (
          <button
            type='button'
            className={cn(
              'focus-outline px-2 h-10 text-sm border-b-2',
              analyzing ? 'border-primary text-primary font-medium' : 'border-transparent text-muted-foreground'
            )}
            aria-pressed={analyzing}
            title={tx('tx.placement.open')}
            onClick={() => {
              if (!analyzing && result) placement.select({ schema: result, item: currentID });
            }}
          >
            {tx('tx.placement.analysis')}
          </button>
        ) : null}
        <span className='ml-auto truncate text-sm font-medium' title={selectedOperation?.title}>
          {selectedOperation?.alias}
        </span>
        <MiniButton
          tabIndex={0}
          className='focus-outline md:mr-(--navigation-inset)'
          title={tx('tx.general.close')}
          icon={<IconClose size='1.25rem' />}
          onClick={closePanel}
        />
      </div>
      {!mounted ? null : !selectedOperation ? (
        <div className='text-center text-sm p-4'>{tx('tx.oss.sidebar.empty.hint')}</div>
      ) : !result ? (
        <div className='flex flex-col gap-3 p-4 text-sm'>
          <p>{tx('tx.operation.attachment.none')}</p>
          <InfoOperation operation={selectedOperation} />
        </div>
      ) : analyzing ? (
        <PlacementPanel key={result} state={placement} />
      ) : (
        <div className='flex min-h-0 flex-1 flex-col'>
          {selectedOperation.operation_type === OperationType.SYNTHESIS && !selectedOperation.has_additions ? (
            <div className='flex flex-col gap-3 border-b p-4 text-sm'>
              <p>{tx('tx.operation.attachment.validate.noOriginalCst')}</p>
              <InfoOperation operation={selectedOperation} />
            </div>
          ) : null}
          <Suspense fallback={<Loader />}>
            <ViewSchema
              key={result}
              schemaID={result}
              initial={currentID}
              onActive={item => setActive({ schema: result, item })}
              isMutable={
                isMutable && (selectedOperation.operation_type !== OperationType.INPUT || !selectedOperation.is_import)
              }
            />
          </Suspense>
        </div>
      )}
    </aside>
  );
}
