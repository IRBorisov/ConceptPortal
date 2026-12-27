'use client';

import { ReactFlowProvider } from '@xyflow/react';

import { useTx } from '@/i18n';
import { type RSForm } from '@rsconcept/domain/library';

import { useConceptNavigation } from '@/app';

import { MiniButton } from '@/components/control';
import { IconRSForm } from '@/components/icons';
import { ModalView } from '@/components/modal';

import { useRsformDialogsStore } from '../rsform-dialog-store';

import { ConnectivityGraph } from './connectivity-graph';
import { TGReadonlyFlow } from './tg-readonly-flow';

export interface DlgShowTermGraphProps {
  schema: RSForm;
  connectivity?: boolean;
  origins?: Record<number, string>;
}

export function DlgShowTermGraph() {
  const tx = useTx();
  const { schema, connectivity, origins } = useRsformDialogsStore(state => state.props as DlgShowTermGraphProps);
  const hideDialog = useRsformDialogsStore(state => state.hideDialog);
  const router = useConceptNavigation();

  function handleOpenSchema(event: React.MouseEvent<HTMLButtonElement, MouseEvent>) {
    event.preventDefault();
    event.stopPropagation();
    hideDialog();
    router.gotoTermGraph(schema.id, event.ctrlKey || event.metaKey);
  }

  return (
    <ModalView
      className={
        connectivity
          ? 'w-[calc(100dvw-2.5rem)] h-[calc(100dvh-5rem)] max-h-[calc(100svh-5rem)] overflow-hidden border-t'
          : 'relative w-[calc(100dvw-3rem)] h-[calc(100dvh-3rem)]'
      }
      flush={connectivity}
      fullScreen={!connectivity}
      noFooterButton={connectivity}
      header={tx(connectivity ? 'tx.placement.connectivity' : 'tx.termGraph')}
    >
      <MiniButton
        title={tx('tx.schema.goto')}
        noPadding
        className='absolute z-pop top-2 left-2'
        icon={<IconRSForm size='1.25rem' className='text-primary' />}
        onClick={handleOpenSchema}
      />
      <ReactFlowProvider>
        {connectivity ? <ConnectivityGraph schema={schema} origins={origins} /> : <TGReadonlyFlow schema={schema} />}
      </ReactFlowProvider>
    </ModalView>
  );
}
