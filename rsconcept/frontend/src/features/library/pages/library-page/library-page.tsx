'use client';

import { useState } from 'react';

import { useTx } from '@/i18n';

import { useAuth } from '@/features/auth/backend/use-auth';

import { MiniButton } from '@/components/control';
import { ExportDropdown } from '@/components/control/export-dropdown';
import { IconClose } from '@/components/icons';
import { cn } from '@/components/utils';

import { useApplyLibraryFilter } from '../../backend/use-apply-library-filter';
import { useLibrary } from '../../backend/use-library';
import { useLibraryContextSearch } from '../../backend/use-library-context-search';
import { usePersonalLibrary } from '../../backend/use-personal-library';
import { useRenameLocation } from '../../backend/use-rename-location';
import { useLibraryDialogsStore } from '../../dialogs/library-dialog-store';
import { selectCollection } from '../../models/select-collection';
import { useCreateLibraryFilter, useLibrarySearchStore } from '../../stores/library-search';

import { ContextResults } from './context-results';
import { LocationBreadcrumb } from './location-breadcrumb';
import { TableLibraryItems } from './table-library-items';
import { ToolbarSearch } from './toolbar-search';
import { ViewSideLocation } from './view-side-location';

export function LibraryPage() {
  const tx = useTx();
  const { user, isAnonymous } = useAuth();
  const { items: libraryItems } = useLibrary();
  const { renameLocation } = useRenameLocation();

  const location = useLibrarySearchStore(state => state.location);
  const setLocation = useLibrarySearchStore(state => state.setLocation);

  const [foldersOpen, setFoldersOpen] = useState(false);
  const [fullTable, setFullTable] = useState(false);
  const personal = usePersonalLibrary();
  const collection = useLibrarySearchStore(state => (isAnonymous ? 'all' : state.collection));
  const filter = useCreateLibraryFilter();
  const contextSearch = useLibraryContextSearch({
    query: filter.query,
    contextFields: filter.contextFields,
    enabled: filter.searchMode === 'context'
  });
  const { filtered } = useApplyLibraryFilter(filter, contextSearch);
  const favorites = personal.data ? new Set(personal.data.favorites) : undefined;
  const items = selectCollection(filtered, collection, personal.data);
  const hasContextResults = contextSearch.phase === 'ready' && items.length > 0;
  const emptyLabel =
    collection !== 'all' && personal.loading
      ? tx('tx.general.loading')
      : collection !== 'all' && personal.failed
        ? tx('tx.lib.collection.error')
        : contextSearch.phase === 'pending'
          ? tx('tx.lib.search.context.pending')
          : contextSearch.phase === 'error'
            ? tx('tx.lib.search.context.error')
            : undefined;

  const showChangeLocation = useLibraryDialogsStore(state => state.showChangeLocation);
  const canRename = (() => {
    if (location.length <= 3 || isAnonymous) {
      return false;
    }
    if (user.is_staff) {
      return true;
    }
    const owned = libraryItems.filter(item => item.owner == user.id);
    const located = owned.filter(item => item.location == location || item.location.startsWith(`${location}/`));
    return located.length !== 0;
  })();

  function handleRenameLocation(newLocation: string) {
    void renameLocation({
      target: location,
      new_location: newLocation
    }).then(() => setLocation(newLocation));
  }

  return (
    <div className='relative flex h-full min-h-0 overflow-x-clip bg-card'>
      <ViewSideLocation
        className={cn('w-full md:w-52 lg:w-60 shrink-0', !foldersOpen && 'max-md:hidden')}
        onNavigate={() => setFoldersOpen(false)}
      />
      {foldersOpen ? (
        <MiniButton
          tabIndex={0}
          className='absolute right-2 top-1 mr-(--navigation-inset) md:hidden'
          icon={<IconClose size='1.25rem' />}
          title={tx('tx.general.close')}
          onClick={() => setFoldersOpen(false)}
        />
      ) : null}
      <div className={cn('flex flex-col flex-1 min-w-0 pt-2', foldersOpen && 'max-md:hidden')}>
        <div className='flex items-center gap-2 px-2 mb-1.5 mr-(--navigation-inset)'>
          <LocationBreadcrumb
            className='grow min-w-0'
            collection={collection}
            count={items.length}
            onShowFolders={() => setFoldersOpen(true)}
            canRename={canRename}
            onRenameLocation={() => showChangeLocation({ initial: location, onChangeLocation: handleRenameLocation })}
          />
          <ExportDropdown data={items} filename='library' />
        </div>
        <ToolbarSearch
          className='px-2'
          pending={contextSearch.isPending}
          hasContextResults={hasContextResults}
          fullTable={fullTable}
          onToggleTable={() => setFullTable(value => !value)}
        />
        {!fullTable && hasContextResults ? (
          <ContextResults
            key={filter.query}
            items={items}
            query={filter.query.trim()}
            snippets={contextSearch.snippets}
            favorites={favorites}
          />
        ) : (
          <TableLibraryItems
            key={collection}
            fullTable={fullTable}
            items={items}
            recent={collection === 'recent'}
            favorites={favorites}
            emptyLabel={emptyLabel}
          />
        )}
      </div>
    </div>
  );
}
