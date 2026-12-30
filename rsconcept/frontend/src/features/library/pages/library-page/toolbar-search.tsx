'use client';

import { useTx } from '@/i18n';

import { SelectUser } from '@/features/users/components/select-user';

import { MiniButton } from '@/components/control';
import { IconFilterReset, IconTable } from '@/components/icons';
import { SearchBar } from '@/components/input';
import { cn } from '@/components/utils';

import { useLibrary } from '../../backend/use-library';
import { useHasCustomFilter, useLibrarySearchStore } from '../../stores/library-search';

import { PopoverContextFields } from './popover-context-fields';
import { SelectorLibraryFilter } from './selector-library-filter';
import { SelectorSearchMode } from './selector-search-mode';

interface ToolbarSearchProps {
  pending: boolean;
  hasContextResults: boolean;
  fullTable: boolean;
  onToggleTable: () => void;
  className?: string;
}

export function ToolbarSearch({ className, pending, hasContextResults, fullTable, onToggleTable }: ToolbarSearchProps) {
  const tx = useTx();
  const { items } = useLibrary();

  const query = useLibrarySearchStore(state => state.query);
  const setQuery = useLibrarySearchStore(state => state.setQuery);
  const searchMode = useLibrarySearchStore(state => state.searchMode);
  const filterUser = useLibrarySearchStore(state => state.filterUser);
  const setFilterUser = useLibrarySearchStore(state => state.setFilterUser);

  const resetFilter = useLibrarySearchStore(state => state.resetFilter);
  const hasCustomFilter = useHasCustomFilter();
  const tableHint = hasContextResults
    ? fullTable
      ? tx('tx.lib.search.showExcerpts')
      : tx('tx.lib.search.hideExcerpts')
    : fullTable
      ? tx('tx.lib.search.compact')
      : tx('tx.lib.search.allColumns');

  function filterNonEmptyUsers(userID: number): boolean {
    return items.some(item => item.owner === userID);
  }

  function handleSelectUser(userID: number | null) {
    setFilterUser(userID);
  }

  return (
    <div
      className={cn('flex flex-wrap items-center gap-x-2 gap-y-1 text-base sm:text-sm', className)}
      data-tour='library-search'
    >
      <div className='flex items-center gap-2 grow basis-full lg:basis-64 min-w-0'>
        <MiniButton
          tabIndex={0}
          className='size-9 shrink-0 grid place-items-center focus-visible:ring-2'
          title={tx('tx.general.filter.reset')}
          icon={<IconFilterReset size='1.25rem' className='icon-primary' />}
          onClick={resetFilter}
          disabled={!hasCustomFilter}
        />
        <div className='flex items-center gap-1 flex-1 min-w-0 rounded-lg border bg-input px-1 focus-within:border-primary'>
          <SearchBar
            id='library_search'
            placeholder={searchMode === 'context' ? tx('tx.lib.search.inside') : tx('tx.lib.search.placeholder')}
            noBorder
            loading={pending}
            className='min-w-0'
            query={query}
            onChangeQuery={setQuery}
          />
          {searchMode === 'context' ? <PopoverContextFields /> : null}
        </div>
      </div>
      <SelectorLibraryFilter />
      <MiniButton
        tabIndex={0}
        title={tableHint}
        aria-label={tx('tx.lib.search.fullTable')}
        aria-description={tableHint}
        icon={<IconTable size='1.125rem' />}
        aria-pressed={fullTable}
        onClick={onToggleTable}
        className={cn(
          'grid size-8 shrink-0 place-items-center focus-visible:ring-2 aria-pressed:bg-accent-blue/50 aria-pressed:text-primary',
          !hasContextResults && 'lg:hidden'
        )}
      />
      <div className='flex basis-full flex-wrap items-center justify-between gap-2 border-b'>
        <SelectorSearchMode />
        <SelectUser
          aria-label={tx('tx.lib.search.byOwner')}
          placeholder={tx('tx.general.role.owner')}
          className='h-9 w-full min-w-0 max-w-full rounded-lg text-foreground/75 sm:w-52 sm:max-w-[60%]'
          filter={filterNonEmptyUsers}
          value={filterUser}
          onChange={handleSelectUser}
        />
      </div>
    </div>
  );
}
