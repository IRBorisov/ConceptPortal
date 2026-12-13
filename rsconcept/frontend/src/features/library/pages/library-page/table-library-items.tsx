'use client';

import { useTx } from '@/i18n';
import { type LibraryItem } from '@rsconcept/domain/library';

import { TextURL } from '@/components/control';
import { DataTable, type VisibilityState } from '@/components/data-table';
import { cn } from '@/components/utils';
import { useWindowSize } from '@/hooks/use-window-size';
import { usePreferencesStore } from '@/stores/preferences';

import { useLibrarySearchStore } from '../../stores/library-search';

import { useLibraryColumns } from './use-library-columns';
import { useOpenLibraryItem } from './use-open-library-item';

interface TableLibraryItemsProps {
  items: LibraryItem[];
  fullTable: boolean;
  favorites: ReadonlySet<number> | undefined;
  recent: boolean;
  /** Replaces the finished-empty copy while a context search is unfinished or failed. */
  emptyLabel?: string;
}

export function TableLibraryItems({ items, emptyLabel, favorites, recent, fullTable }: TableLibraryItemsProps) {
  const tx = useTx();
  const handleOpenItem = useOpenLibraryItem();
  const { isSmall, isLg } = useWindowSize();
  const resetFilter = useLibrarySearchStore(state => state.resetFilter);

  const itemsPerPage = usePreferencesStore(state => state.libraryPagination);
  const setItemsPerPage = usePreferencesStore(state => state.setLibraryPagination);

  const compact = !isLg && !fullTable;
  const columns = useLibraryColumns(favorites, compact);
  const columnVisibility: VisibilityState = {
    owner: !compact,
    alias: !compact,
    time_update: !compact || !isSmall,
    favorite: !!favorites
  };

  return (
    <div data-tour='library-table' className='flex min-h-0 flex-col'>
      <DataTable
        id='library_data'
        columns={columns}
        data={items}
        className={cn(
          'cc-scroll-y text-base sm:text-sm [&_td]:py-2.5 [&_td]:border-border/50 [&_th]:text-foreground/70',
          fullTable && 'max-lg:[&_table]:min-w-160'
        )}
        conditionalRowStyles={[{ when: () => true, className: 'bg-card' }]}
        noDataComponent={
          <div className='cc-column dense p-3 items-center min-h-24'>
            <p>{emptyLabel ?? tx('tx.list.empty')}</p>
            {emptyLabel ? null : (
              <p className='flex gap-6'>
                <TextURL text={tx('tx.schema.create')} href='/library/create' />
                <TextURL text={tx('tx.general.filter.reset')} onClick={resetFilter} />
              </p>
            )}
          </div>
        }
        columnVisibility={columnVisibility}
        onRowClicked={handleOpenItem}
        enableSorting
        initialSorting={
          recent
            ? undefined
            : {
                id: 'time_update',
                desc: true
              }
        }
        enablePagination
        paginationPerPage={itemsPerPage}
        onChangePaginationOption={setItemsPerPage}
        paginationOptions={[10, 20, 30, 50, 100]}
      />
    </div>
  );
}
