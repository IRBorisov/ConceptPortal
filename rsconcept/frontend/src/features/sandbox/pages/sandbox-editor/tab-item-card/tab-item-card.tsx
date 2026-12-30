'use client';

import { useSyncExternalStore } from 'react';

import { useTx } from '@/i18n';
import { calculateModelStats } from '@rsconcept/domain/library/rsmodel-api';

import { useModelEdit } from '@/features/rsmodel/pages/rsmodel-page/model-edit-context';
import { ViewModelStats } from '@/features/rsmodel/pages/rsmodel-page/tab-model-card/view-model-stats';

import { cn } from '@/components/utils';
import { useFitHeight } from '@/stores/app-layout';
import { useModificationStore } from '@/stores/modification';
import { globalIDs } from '@/utils/constants';

import { FormSandboxItem } from './form-sandbox-item';

export function TabItemCard() {
  const tx = useTx();
  const { engine, schema } = useModelEdit();
  const isModified = useModificationStore(state => state.isModified);
  const engineGeneration = useSyncExternalStore(
    onStoreChange => engine.subscribeChanges(onStoreChange),
    () => engine.getChangeGeneration()
  );
  const stats = calculateModelStats(schema, engine, engineGeneration);

  function initiateSubmit() {
    const element = document.getElementById(globalIDs.library_item_editor) as HTMLFormElement;
    if (element) {
      element.requestSubmit();
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if ((event.ctrlKey || event.metaKey) && event.code === 'KeyS') {
      if (isModified) {
        initiateSubmit();
      }
      event.preventDefault();
    }
  }

  const sideBarHeight = useFitHeight('5.2rem');

  return (
    <div
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      className={cn('relative md:w-fit md:max-w-fit max-w-136', 'flex flex-col gap-3 px-6 pt-8 md:flex-row md:gap-6')}
    >
      <FormSandboxItem key={schema.id} className='w-full min-w-0 sm:min-w-88 sm:w-120 mx-0 md:mx-auto' />

      <div className='w-80 md:w-56 md:mt-1 mx-auto max-w-full flex flex-col gap-2'>
        <p className='text-sm text-muted-foreground px-1'>
          {tx('tx.sandbox.status.line', {
            schema: stats.count_problematic,
            model:
              stats.count_missing_base +
              stats.count_false_axioms +
              stats.count_invalid_data +
              stats.count_invalid_calculations +
              stats.count_empty_terms
          })}
        </p>
        <ViewModelStats stats={stats} className='overflow-y-auto' style={{ maxHeight: sideBarHeight }} />
      </div>
    </div>
  );
}
