'use client';

import { useTx } from '@/i18n';
import { calculateSchemaStats } from '@rsconcept/domain/library/rsform-api';

import { EditorLibraryItem } from '@/features/library/components/editor-library-item';

import { cn } from '@/components/utils';
import { useFitHeight } from '@/stores/app-layout';
import { useModificationStore } from '@/stores/modification';
import { globalIDs } from '@/utils/constants';

import { useSchemaEdit } from '../schema-edit-context';

import { FormSchema } from './form-schema';
import { ViewSchemaStats } from './view-schema-stats';

export function TabSchemaCard() {
  const tx = useTx();
  const { schema, isContentEditable } = useSchemaEdit();
  const isModified = useModificationStore(state => state.isModified);
  const stats = calculateSchemaStats(schema);

  function initiateSubmit() {
    const element = document.getElementById(globalIDs.library_item_editor) as HTMLFormElement;
    if (element) {
      element.requestSubmit();
    }
  }

  function handleInput(event: React.KeyboardEvent<HTMLDivElement>) {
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
      onKeyDown={handleInput}
      className={cn(
        'relative w-full min-w-0 md:w-fit md:max-w-fit max-w-136',
        'flex flex-col gap-3 px-6 pt-8 md:flex-row md:gap-6'
      )}
    >
      <div className='relative cc-column mx-0 w-full min-w-0 md:mx-auto'>
        {!isContentEditable ? <p className='px-1 text-sm text-muted-foreground'>{tx('tx.lib.item.readOnly')}</p> : null}
        <FormSchema key={schema.id} className='w-full min-w-0 sm:min-w-88 sm:w-120' />
        <EditorLibraryItem item={schema} isProduced={schema.is_produced} />
      </div>

      <ViewSchemaStats
        stats={stats}
        className='h-min w-80 md:w-56 md:mt-1 mx-auto overflow-y-auto max-w-full'
        style={{ maxHeight: sideBarHeight }}
      />
    </div>
  );
}
