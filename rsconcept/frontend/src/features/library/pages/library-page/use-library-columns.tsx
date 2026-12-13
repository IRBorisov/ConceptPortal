'use client';

import { useIntl } from 'react-intl';

import { useTx } from '@/i18n';
import { type LibraryItem } from '@rsconcept/domain/library';

import { useLabelUser } from '@/features/users/backend/use-label-user';

import { createColumnHelper } from '@/components/data-table';
import { useWindowSize } from '@/hooks/use-window-size';

import { FavoriteButton } from './favorite-button';
import { LibraryItemBadge } from './library-item-badge';

const columnHelper = createColumnHelper<LibraryItem>();

export function useLibraryColumns(favorites: ReadonlySet<number> | undefined, compact: boolean) {
  const { isSmall } = useWindowSize();
  const intl = useIntl();
  const tx = useTx();

  const getUserLabel = useLabelUser();

  return [
    columnHelper.accessor('item_type', {
      id: 'item_type',
      header: '',
      size: 80,
      enableSorting: false,
      cell: props => <LibraryItemBadge type={props.getValue()} />
    }),
    columnHelper.accessor('alias', {
      id: 'alias',
      header: tx('tx.lib.alias'),
      size: 150,
      minSize: 80,
      maxSize: 150,
      enableSorting: true,
      cell: props => <span className='block text-foreground/70 wrap-anywhere min-w-20'>{props.getValue()}</span>,
      sortFn: 'text'
    }),
    columnHelper.accessor('title', {
      id: 'title',
      header: tx('tx.lib.title'),
      size: 1200,
      minSize: 200,
      maxSize: 1200,
      enableSorting: true,
      sortFn: 'text',
      cell: props => {
        const item = props.row.original;
        return (
          <div className='min-w-0'>
            <button
              type='button'
              className='block text-left font-medium cursor-pointer hover:text-primary focus-outline wrap-anywhere'
            >
              {item.title || item.alias}
            </button>
            {compact ? (
              <span className='block text-sm sm:text-xs text-foreground/70 wrap-anywhere'>
                {item.title && <>{item.alias} · </>}
                {isSmall && (
                  <span className='whitespace-nowrap tabular-nums'>
                    {new Date(item.time_update).toLocaleDateString(intl.locale)}
                  </span>
                )}
                <span className='max-sm:block'>{getUserLabel(item.owner)}</span>
              </span>
            ) : null}
          </div>
        );
      }
    }),
    columnHelper.accessor('owner', {
      id: 'owner',
      header: tx('tx.general.role.owner'),
      size: 440,
      minSize: 100,
      maxSize: 440,
      cell: props => (
        <span className='block min-w-32 wrap-anywhere text-foreground/70'>{getUserLabel(props.getValue())}</span>
      ),
      enableSorting: true,
      sortFn: 'text'
    }),
    columnHelper.accessor('time_update', {
      id: 'time_update',
      header: () => <span className='min-w-20'>{isSmall ? tx('tx.general.date') : tx('tx.general.date.updated')}</span>,
      cell: props => (
        <span className='whitespace-nowrap text-foreground/70 tabular-nums'>
          {new Date(props.getValue()).toLocaleString(intl.locale, {
            year: '2-digit',
            month: '2-digit',
            day: '2-digit',
            ...(!isSmall && {
              hour: '2-digit',
              minute: '2-digit'
            })
          })}
        </span>
      ),
      enableSorting: true,
      sortFn: 'datetime',
      sortDescFirst: true
    }),
    columnHelper.display({
      id: 'favorite',
      header: '',
      size: 44,
      enableSorting: false,
      cell: props => (
        <FavoriteButton
          key={props.row.original.id}
          itemID={props.row.original.id}
          selected={!!favorites?.has(props.row.original.id)}
        />
      )
    })
  ];
}
