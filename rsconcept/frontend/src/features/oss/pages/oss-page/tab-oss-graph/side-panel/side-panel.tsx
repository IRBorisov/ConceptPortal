'use client';

import { Suspense, useEffect, useEffectEvent, useState } from 'react';
import { useDebounce } from 'use-debounce';

import { useTx } from '@/i18n';
import { NodeType, OperationType } from '@rsconcept/domain/library';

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
  const { isMutable, selectedItems } = useOssEdit();
  const selectedOperation =
    selectedItems.length === 1 && selectedItems[0].nodeType === NodeType.OPERATION ? selectedItems[0] : null;

  const closePanel = usePreferencesStore(state => state.toggleShowOssSidePanel);
  const showPanel = usePreferencesStore(state => state.showOssSidePanel);
  const [active, setActive] = useState<{ schema: number; item: number | null } | null>(null);
  const analyzed = placement.target;
  const open = showPanel || !!analyzed;
  const [wasOpen] = useDebounce(open, PARAMETER.moveDuration);
  const operation = placement.root || selectedOperation;
  const result = operation?.result;
  const currentID = active?.schema === result ? (active?.item ?? null) : null;
  function contents() {
    if (analyzed) setActive(analyzed);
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
            !analyzed ? 'border-primary text-primary font-medium' : 'border-transparent text-muted-foreground'
          )}
          aria-pressed={!analyzed}
          onClick={contents}
        >
          {tx('tx.lib.contents')}
        </button>
        {result ? (
          <button
            type='button'
            className={cn(
              'focus-outline px-2 h-10 text-sm border-b-2',
              analyzed ? 'border-primary text-primary font-medium' : 'border-transparent text-muted-foreground'
            )}
            aria-pressed={!!analyzed}
            title={tx('tx.placement.open')}
            onClick={() => {
              if (!analyzed) placement.select({ schema: result, item: currentID });
            }}
          >
            {tx('tx.placement.analysis')}
          </button>
        ) : null}
        <span className='ml-auto truncate text-sm font-medium' title={operation?.title}>
          {operation?.alias}
        </span>
        <MiniButton
          tabIndex={0}
          className='focus-outline md:mr-(--navigation-inset)'
          title={tx('tx.general.close')}
          icon={<IconClose size='1.25rem' />}
          onClick={close}
        />
      </div>
      {!open && !wasOpen ? null : analyzed ? (
        <PlacementPanel state={placement} />
      ) : !selectedOperation ? (
        <div className='text-center text-sm p-4'>{tx('tx.oss.sidebar.empty.hint')}</div>
      ) : !result ? (
        <div className='text-center text-sm p-4'>{tx('tx.operation.attachment.none')}</div>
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
