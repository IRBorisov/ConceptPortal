'use client';

import { Suspense, useEffect, useEffectEvent, useState } from 'react';
import { useDebounce } from 'use-debounce';

import { useTx } from '@/i18n';
import { OperationType } from '@rsconcept/domain/library';

import { MiniButton } from '@/components/control';
import { IconClose } from '@/components/icons';
import { Loader } from '@/components/loader';
import { cn } from '@/components/utils';
import { useAppLayoutStore } from '@/stores/app-layout';
import { usePreferencesStore } from '@/stores/preferences';
import { PARAMETER } from '@/utils/constants';

import { useOssEdit } from '../../oss-edit-context';

import { PlacementPanel } from './placement-panel';
import { type PlacementState } from './use-placement';
import { ViewSchema } from './view-schema';

export function SidePanel({ placement }: { placement: PlacementState }) {
  const tx = useTx();
  const setToastBottom = useAppLayoutStore(state => state.setToastBottom);
  const onSetToastBottom = useEffectEvent(setToastBottom);
  const { isMutable } = useOssEdit();
  const { selectedOperation, analyzing } = placement;

  const closePanel = usePreferencesStore(state => state.toggleShowOssSidePanel);
  const showPanel = usePreferencesStore(state => state.showOssSidePanel);
  const [active, setActive] = useState<{ schema: number; item: number | null } | null>(null);
  const open = showPanel || analyzing;
  const [wasOpen] = useDebounce(open, PARAMETER.moveDuration);
  const result = selectedOperation?.result;
  const currentID = active?.schema === result ? (active?.item ?? null) : null;
  function contents() {
    if (placement.target) setActive(placement.target);
    placement.select(null);
    if (!showPanel) closePanel();
  }
  function close() {
    placement.select(null);
    if (showPanel) closePanel();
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
          onClick={close}
        />
      </div>
      {!open && !wasOpen ? null : !selectedOperation ? (
        <div className='text-center text-sm p-4'>{tx('tx.oss.sidebar.empty.hint')}</div>
      ) : !result ? (
        <div className='text-center text-sm p-4'>{tx('tx.operation.attachment.none')}</div>
      ) : analyzing ? (
        <PlacementPanel key={result} state={placement} />
      ) : (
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
      )}
    </aside>
  );
}
