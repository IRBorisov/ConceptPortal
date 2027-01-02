import { useEffect, useState } from 'react';
import { ReactFlowProvider } from '@xyflow/react';

import { useTx } from '@/i18n';

import { useOnboardingStore } from '@/features/onboarding/stores/onboarding';

import { Button } from '@/components/control';
import { useWindowSize } from '@/hooks/use-window-size';

import { InteractionMode, useTermGraphStore } from '../../../stores/term-graph';
import { useSchemaEdit } from '../schema-edit-context';
import { TabSchemaList } from '../tab-schema-list';

import { TGFlow } from './tg-flow';

export function TabSchemaGraph() {
  const tx = useTx();
  const { isSmall } = useWindowSize();
  const [showGraph, setShowGraph] = useState(false);
  const tourActive = useOnboardingStore(state => state.activeTourID !== null);
  const setMode = useTermGraphStore(state => state.setMode);
  const { isContentEditable } = useSchemaEdit();

  useEffect(
    function adjustAccessMode() {
      if (!isContentEditable) {
        setMode(InteractionMode.explore);
      }
    },
    [isContentEditable, setMode]
  );

  if (isSmall && !showGraph && !tourActive) {
    return (
      <div className='flex flex-col min-h-0 h-full pt-8'>
        <div className='flex flex-wrap items-center gap-3 px-3 py-2'>
          <p className='text-sm text-muted-foreground'>{tx('tx.termGraph.phone.hint')}</p>
          <Button text={tx('tx.termGraph.phone.showGraph')} onClick={() => setShowGraph(true)} />
        </div>
        <TabSchemaList />
      </div>
    );
  }

  return (
    <div className='flex min-h-0 flex-1 flex-col'>
      {!isContentEditable ? (
        <p className='px-3 pt-8 text-sm text-muted-foreground'>{tx('tx.lib.item.readOnly')}</p>
      ) : null}
      <ReactFlowProvider>
        <TGFlow />
      </ReactFlowProvider>
    </div>
  );
}
