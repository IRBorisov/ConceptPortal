'use client';

import { useTx } from '@/i18n';
import { type Graph } from '@rsconcept/domain/graph/graph';
import { type LibraryItemReference } from '@rsconcept/domain/library';

import { useConceptNavigation } from '@/app';
import { MiniSelectorOSS } from '@/features/library/components/mini-selector-oss';
import { canToggleCrucial } from '@/features/rsform/utils/constituent-editing';

import { MiniButton } from '@/components/control';
import { IconCrucial, IconDestroy, IconEdit2, IconLinkAll, IconNewItem, IconTypeGraph } from '@/components/icons';
import { cn } from '@/components/utils';
import { prepareTooltip } from '@/utils/format';

import { DefinitionChainButton, PlacementButton } from '../../../components/placement-button';
import { RelationRepair } from '../../../components/relation/relation-repair';
import { useRsformDialogsStore } from '../../../dialogs/rsform-dialog-store';
import { useSchemaEdit } from '../schema-edit-context';

import { useHandleActions } from './use-handle-actions';

interface ToolbarTGEditProps {
  className?: string;
  graph: Graph<number>;
}

export function ToolbarTGEdit({ className, graph }: ToolbarTGEditProps) {
  const tx = useTx();
  const show = useRsformDialogsStore(s => s.showShowTermGraph);
  const router = useConceptNavigation();
  const { schema, selectedCst, isContentEditable, canDeleteSelected, toggleCrucial, isProcessing } = useSchemaEdit();

  const { handleCreateCst, handleDeleteSelected, handelFastEdit, handleShowTypeGraph } = useHandleActions(graph);

  function handleSelectOss(event: React.MouseEvent<HTMLElement>, newValue: LibraryItemReference) {
    router.gotoOss(newValue.id, event.ctrlKey || event.metaKey);
  }

  return (
    <div className={cn('cc-icons pointer-events-auto', className)} data-tour='graph-edit'>
      {schema.oss.length > 0 ? <MiniSelectorOSS items={schema.oss} onSelect={handleSelectOss} /> : null}
      <RelationRepair />
      {selectedCst.length === 1 ? (
        <>
          <DefinitionChainButton schema={schema} id={selectedCst[0]} />
          <PlacementButton schema={schema} id={selectedCst[0]} />
        </>
      ) : null}
      <MiniButton
        tabIndex={0}
        className='focus-outline'
        title={tx('tx.placement.connectivity')}
        icon={<IconLinkAll size='1.25rem' className='icon-primary' />}
        onClick={() => show({ schema, connectivity: true })}
      />
      <MiniButton
        icon={<IconTypeGraph size='1.25rem' className='icon-primary' />}
        title={tx('tx.typeGraph.fromSelected')}
        onClick={handleShowTypeGraph}
      />
      {isContentEditable ? (
        <MiniButton
          title={prepareTooltip(tx('tx.cst.crucial'), 'F')}
          aria-label={tx('tx.cst.crucial.toggle')}
          icon={<IconCrucial size='1.25rem' className='icon-primary' />}
          onClick={toggleCrucial}
          disabled={isProcessing || !canToggleCrucial(schema, selectedCst)}
        />
      ) : null}
      {isContentEditable ? (
        <MiniButton
          title={prepareTooltip(tx('tx.general.selection.selected.delete'), 'Delete, `')}
          icon={<IconDestroy size='1.25rem' className='icon-red' />}
          onClick={handleDeleteSelected}
          disabled={!canDeleteSelected || isProcessing}
        />
      ) : null}
      {isContentEditable ? (
        <MiniButton
          title={prepareTooltip(tx('tx.cst.new'), 'R')}
          icon={<IconNewItem size='1.25rem' className='icon-green' />}
          onClick={handleCreateCst}
          disabled={isProcessing}
        />
      ) : null}
      {isContentEditable ? (
        <MiniButton
          title={prepareTooltip(tx('tx.cst.edit'), 'Alt + V')}
          icon={<IconEdit2 size='1.25rem' className='icon-primary' />}
          onClick={handelFastEdit}
          disabled={isProcessing || selectedCst.length !== 1}
        />
      ) : null}
    </div>
  );
}
