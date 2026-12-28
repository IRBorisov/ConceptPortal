'use client';

import { type ReactNode } from 'react';

import { useTx } from '@/i18n';

import { MiniButton } from '@/components/control';
import { IconFilterReset } from '@/components/icons';
import { SearchBar } from '@/components/input';
import { cn } from '@/components/utils';

import { hasActiveCstFilter, useCstSearchStore } from '../../stores/cst-search';

import { SelectorCstFilter } from './selector-cst-filter';

interface ConstituentsSearchProps {
  id?: string;
  actions?: ReactNode;
  showModelFilter?: boolean;
  stopSearchKeyPropagation?: boolean;
  compact?: boolean;
  className?: string;
  onSearchBlur?: (event: React.FocusEvent<HTMLInputElement>) => void;
  onSearchKeyDown?: (event: React.KeyboardEvent<HTMLInputElement>) => void;
}

export function ConstituentsSearch({ showModelFilter, actions, ...props }: ConstituentsSearchProps) {
  const query = useCstSearchStore(state => state.query);
  const setQuery = useCstSearchStore(state => state.setQuery);
  const filter = useCstSearchStore(state => state.filter);

  return (
    <ConstituentsSearchRow
      {...props}
      query={query}
      onChangeQuery={setQuery}
      hasActiveFilter={hasActiveCstFilter(query, filter)}
      onReset={() => useCstSearchStore.getState().reset()}
    >
      <SelectorCstFilter showModelFilter={showModelFilter} className={props.compact ? 'shrink-0' : undefined} />
      {actions}
    </ConstituentsSearchRow>
  );
}

interface SearchRowProps extends Omit<ConstituentsSearchProps, 'showModelFilter' | 'actions'> {
  query: string;
  onChangeQuery: (value: string) => void;
  hasActiveFilter: boolean;
  onReset: () => void;
  children: ReactNode;
}

export function ConstituentsSearchRow({
  id,
  query,
  onChangeQuery,
  hasActiveFilter,
  onReset,
  children,
  stopSearchKeyPropagation,
  compact,
  className,
  onSearchBlur,
  onSearchKeyDown
}: SearchRowProps) {
  const tx = useTx();

  return (
    <div
      className={cn(
        'flex items-center pl-2 pr-1',
        compact ? 'h-8 max-w-70 shrink-0 overflow-hidden' : 'bg-input border-b rounded-t-md',
        className
      )}
    >
      <MiniButton
        title={tx('tx.general.filter.reset')}
        icon={<IconFilterReset size='1.25rem' className='icon-primary -mr-1' />}
        onClick={onReset}
        disabled={!hasActiveFilter}
        className={compact ? 'shrink-0' : undefined}
      />
      <SearchBar
        id={id}
        noBorder
        className={cn(compact ? 'min-w-0 w-28' : 'min-w-24 grow')}
        query={query}
        onChangeQuery={onChangeQuery}
        onBlur={onSearchBlur}
        onKeyDown={onSearchKeyDown}
        stopKeyPropagation={stopSearchKeyPropagation}
      />
      {children}
    </div>
  );
}
