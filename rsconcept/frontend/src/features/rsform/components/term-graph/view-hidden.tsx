'use client';

import { useTx } from '@/i18n';
import { type Constituenta, type RSForm } from '@rsconcept/domain/library';

import { isManagedConstituenta } from '@/features/rsform/utils/constituent-editing';

import { MiniButton } from '@/components/control';
import { IconDropArrow, IconDropArrowUp } from '@/components/icons';
import { cn } from '@/components/utils';
import { globalIDs, prefixes } from '@/utils/constants';

import { colorBgGraphNode } from '../../colors';
import { useCstTooltipStore } from '../../stores/cst-tooltip';
import { useTermGraphStore } from '../../stores/term-graph';
import { SelectionStatus } from '../selection-status';

interface ViewHiddenProps {
  items: number[];
  listHeight?: string;
  className?: string;

  schema: RSForm;
  selected?: number[];
  toggleSelect?: (id: number) => void;
  setFocus: (cst: Constituenta) => void;
  onActivate?: (id: number) => void;
}

export function ViewHidden({
  items,
  listHeight,
  schema,
  selected,
  className,
  toggleSelect,
  setFocus,
  onActivate
}: ViewHiddenProps) {
  const tx = useTx();
  const coloring = useTermGraphStore(state => state.coloring);

  const localSelected = selected ? items.filter(id => selected.includes(id)) : [];
  const isFolded = useTermGraphStore(state => state.foldHidden);
  const toggleFolded = useTermGraphStore(state => state.toggleFoldHidden);
  const setActiveCst = useCstTooltipStore(state => state.setActiveCst);

  function handleClick(event: React.MouseEvent<Element>, cstID: number) {
    event.preventDefault();
    event.stopPropagation();
    toggleSelect?.(cstID);
  }

  function handleContextMenu(event: React.MouseEvent<HTMLElement>, target: Constituenta) {
    event.stopPropagation();
    event.preventDefault();
    setFocus(target);
  }

  return (
    <div className={cn('cc-view-hidden relative', className)}>
      <MiniButton
        className='absolute right-[calc(1rem-4px)] top-3 pointer-events-auto'
        noPadding
        title={!isFolded ? tx('tx.general.fold') : tx('tx.general.unfold')}
        icon={!isFolded ? <IconDropArrowUp size='1rem' /> : <IconDropArrow size='1rem' />}
        onClick={toggleFolded}
      />

      <div className={cn('py-2 bg-input border-x', isFolded && 'border-b rounded-b-md')}>
        <div className={cn('w-fit select-none cc-view-hidden-header', !isFolded && 'open')}>
          {localSelected ? (
            <SelectionStatus
              messageId='tx.termGraph.hidden.status'
              selected={localSelected.length}
              total={items.length}
            />
          ) : (
            tx('tx.lib.filter.byHidden')
          )}
        </div>
      </div>

      <div
        tabIndex={-1}
        className={cn(
          'cc-view-hidden-list flex flex-wrap gap-2 justify-center py-2 -mt-2',
          'border-x border-b rounded-b-md bg-popover',
          'text-sm',
          'cc-scroll-y',
          !isFolded && 'open'
        )}
        inert={isFolded}
        style={{ maxHeight: listHeight }}
      >
        {items.map(cstID => {
          const cst = schema.cstByID.get(cstID)!;
          return (
            <button
              key={`${prefixes.cst_hidden_list}${cst.alias}`}
              type='button'
              className={cn(
                'cc-view-hidden-item w-12 rounded-md text-center select-none',
                cst.crucial && 'text-primary',
                localSelected.includes(cstID) && 'selected',
                isManagedConstituenta(cst) && 'inherited'
              )}
              style={{ backgroundColor: colorBgGraphNode(cst, coloring) }}
              onClick={event => handleClick(event, cstID)}
              onContextMenu={event => handleContextMenu(event, cst)}
              onDoubleClick={() => onActivate?.(cstID)}
              data-tooltip-id={globalIDs.constituenta_tooltip}
              onMouseEnter={() => setActiveCst(cst)}
            >
              {cst.alias}
            </button>
          );
        })}
      </div>
    </div>
  );
}
