'use client';

import { useEffect, useEffectEvent } from 'react';

import { useTx } from '@/i18n';
import { type Constituenta } from '@rsconcept/domain/library';
import { calculateSchemaStats, isSchemaIssue } from '@rsconcept/domain/library/rsform-api';

import { useConceptNavigation } from '@/app';
import { useAIStore } from '@/features/ai/stores/ai-context';
import { useFindPredecessor } from '@/features/oss/backend/use-find-predecessor';
import { type ConstituentaBasicsDTO } from '@/features/rsform';
import { useClearAttributions } from '@/features/rsform/backend/use-clear-attributions';
import { useCreateAttribution } from '@/features/rsform/backend/use-create-attribution';
import { useCreateConstituentsBatch } from '@/features/rsform/backend/use-create-constituents-batch';
import { useDeleteAttribution } from '@/features/rsform/backend/use-delete-attribution';
import { useMoveConstituents } from '@/features/rsform/backend/use-move-constituents';
import { useMutatingRSForm } from '@/features/rsform/backend/use-mutating-rsform';
import { useRSForm } from '@/features/rsform/backend/use-rsform';
import { useUpdateConstituenta } from '@/features/rsform/backend/use-update-constituenta';
import { ViewConstituents } from '@/features/rsform/components/view-constituents';
import { useRsformDialogsStore } from '@/features/rsform/dialogs/rsform-dialog-store';
import { hasActiveCstFilter, useCstSearchStore } from '@/features/rsform/stores/cst-search';
import { buildCloneConstituentsBatch } from '@/features/rsform/utils/build-clone-batch';
import { isManagedConstituenta } from '@/features/rsform/utils/constituent-editing';

import { MiniButton } from '@/components/control';
import { type DataTableRowDrop } from '@/components/data-table';
import { IconMoveDown, IconMoveUp } from '@/components/icons';
import { PARAMETER, prefixes } from '@/utils/constants';

import { ToolbarSchema } from './toolbar-schema';

interface ViewSchemaProps {
  initial: number | null;
  onActive: (id: number | null) => void;
  schemaID: number;
  isMutable: boolean;
}

export function ViewSchema({ schemaID, isMutable, initial, onActive }: ViewSchemaProps) {
  const tx = useTx();
  const { schema } = useRSForm({ itemID: schemaID });
  const activeID = initial;
  const setActiveID = onActive;
  const activeCst = activeID ? (schema.cstByID.get(activeID) ?? null) : null;
  const showEditCst = useRsformDialogsStore(state => state.showEditCst);
  const router = useConceptNavigation();
  const { findPredecessor } = useFindPredecessor();
  const { updateConstituenta } = useUpdateConstituenta();
  const { createAttribution } = useCreateAttribution();
  const { deleteAttribution } = useDeleteAttribution();
  const { clearAttributions } = useClearAttributions();
  const { moveConstituents } = useMoveConstituents();
  const { createConstituentsBatch } = useCreateConstituentsBatch();
  const isProcessing = useMutatingRSForm();
  const setCurrentSchema = useAIStore(state => state.setSchema);
  const onSetSchema = useEffectEvent(setCurrentSchema);
  const query = useCstSearchStore(state => state.query);
  const filter = useCstSearchStore(state => state.filter);
  const hasActiveFilter = hasActiveCstFilter(query, filter);
  const canReorderConstituents = isMutable && !isProcessing && schema.items.length > 1 && !hasActiveFilter;
  const canMoveActive = canReorderConstituents && !!activeCst && !isManagedConstituenta(activeCst);
  const stats = calculateSchemaStats(schema);

  useEffect(
    function syncGlobalSchema() {
      onSetSchema(schema);
      return () => onSetSchema(null);
    },
    [schema]
  );

  function handleEditCst(cst: Constituenta) {
    showEditCst({
      schema: schema,
      target: cst,
      onEdit: data => {
        void updateConstituenta({ itemID: schema.id, data });
      },
      onEditSource: () => {
        void findPredecessor(cst.id).then(reference => router.gotoCstEdit(reference.schema, reference.id));
      },
      onAddAttribution: item =>
        void createAttribution({
          itemID: schema.id,
          data: { container: cst.id, attribute: item.id }
        }),
      onRemoveAttribution: item =>
        void deleteAttribution({
          itemID: schema.id,
          data: { container: cst.id, attribute: item.id }
        }),
      onClearAttributions: () =>
        void clearAttributions({
          itemID: schema.id,
          data: { target: cst.id }
        })
    });
  }

  function handleMoveUp() {
    if (!canMoveActive) {
      return;
    }
    const currentIndex = schema.items.reduce((prev, cst, index) => {
      if (activeCst.id !== cst.id) {
        return prev;
      } else if (prev === -1) {
        return index;
      }
      return Math.min(prev, index);
    }, -1);
    const target = Math.max(0, currentIndex - 1);
    void moveConstituents({
      itemID: schema.id,
      data: {
        items: [activeCst.id],
        move_to: target
      }
    });
  }

  function handleMoveDown() {
    if (!canMoveActive) {
      return;
    }
    let count = 0;
    const currentIndex = schema.items.reduce((prev, cst, index) => {
      if (activeCst.id !== cst.id) {
        return prev;
      } else {
        count += 1;
        if (prev === -1) {
          return index;
        }
        return Math.max(prev, index);
      }
    }, -1);
    const target = Math.min(schema.items.length - 1, currentIndex - count + 2);
    void moveConstituents({
      itemID: schema.id,
      data: {
        items: [activeCst.id],
        move_to: target
      }
    });
  }

  function onCreateCst(newCst: ConstituentaBasicsDTO) {
    setActiveID(newCst.id);
    setTimeout(function scrollToCreatedConstituenta() {
      const element = document.getElementById(`${prefixes.cst_list}${newCst.id}`);
      if (element) {
        element.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
          inline: 'end'
        });
      }
    }, PARAMETER.refreshTimeout);
  }

  async function cloneConstituentsFromList(sources: Constituenta[], insertAfter: number | null) {
    const response = await createConstituentsBatch({
      itemID: schema.id,
      data: buildCloneConstituentsBatch(
        schema,
        sources.map(cst => cst.id),
        insertAfter
      )
    });
    const lastCst = response.cst_list[response.cst_list.length - 1];
    if (lastCst) {
      onCreateCst(lastCst);
    }
  }

  function handleRowsDropped(event: DataTableRowDrop<Constituenta>) {
    if (event.isClone) {
      void cloneConstituentsFromList(event.draggedRows, event.afterRow?.id ?? null);
      return;
    }
    if (!canReorderConstituents || event.draggedRows.some(isManagedConstituenta)) return;
    const selected = event.draggedRows.map(cst => cst.id);
    const remaining = schema.items.filter(cst => !selected.includes(cst.id));
    const afterCst = event.afterRow;
    const afterIndex = afterCst === null ? -1 : remaining.findIndex(cst => cst.id === afterCst.id);
    if (afterCst !== null && afterIndex === -1) {
      return;
    }
    void moveConstituents({
      itemID: schema.id,
      data: {
        items: selected,
        move_to: afterIndex + 1
      }
    });
  }

  return (
    <div className='flex flex-col flex-1 min-h-0'>
      <ToolbarSchema
        className='py-1 px-2 bg-background'
        schema={schema}
        activeCst={activeCst}
        isMutable={isMutable}
        onEditActive={() => handleEditCst(activeCst!)}
        setActive={setActiveID}
        resetActive={() => setActiveID(null)}
      />

      <ViewConstituents
        noBorder
        className='flex flex-col flex-1 min-h-0 border-y rounded-none'
        schema={schema}
        activeCst={activeCst}
        isSchemaIssue={isSchemaIssue}
        onActivate={cst => setActiveID(cst.id)}
        enableRowReordering={canReorderConstituents}
        onRowsDropped={handleRowsDropped}
        maxListHeight='100%'
        autoScroll
        stopSearchKeyPropagation
        onDoubleClick={isMutable ? handleEditCst : undefined}
        sidebarActions={
          isMutable ? (
            <div className='flex pl-1'>
              <MiniButton
                title={tx('tx.general.moveUp')}
                className='px-0'
                icon={<IconMoveUp size='1.1rem' className='hover:icon-primary text-muted-foreground' />}
                onClick={handleMoveUp}
                disabled={!canMoveActive}
              />
              <MiniButton
                title={tx('tx.general.moveDown')}
                className='px-0'
                icon={<IconMoveDown size='1.1rem' className='hover:icon-primary text-muted-foreground' />}
                onClick={handleMoveDown}
                disabled={!canMoveActive}
              />
            </div>
          ) : null
        }
      />

      <div className='flex justify-between gap-2 text-xs text-muted-foreground px-3 py-2 flex-wrap'>
        <span>
          {tx('tx.general.total')} <b className='text-foreground'>{stats.count_all}</b>
        </span>
        <span>
          {tx('tx.cst.original.plural.short')}{' '}
          <b className='text-foreground'>{stats.count_all - stats.count_inherited}</b>
        </span>
        <span>
          {tx('tx.concept.inherited.plural')} <b className='text-foreground'>{stats.count_inherited}</b>
        </span>
      </div>
    </div>
  );
}
