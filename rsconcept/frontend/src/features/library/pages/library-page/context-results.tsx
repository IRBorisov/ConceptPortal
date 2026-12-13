'use client';

import { useState } from 'react';

import { useTx } from '@/i18n';
import { type LibraryItem } from '@rsconcept/domain/library';

import { useLabelUser } from '@/features/users/backend/use-label-user';

import { Button } from '@/components/control';
import { cn } from '@/components/utils';

import { labelLibraryLocationPath } from '../../labels';
import { findContextMatch } from '../../models/find-context-match';

import { FavoriteButton } from './favorite-button';
import { LibraryItemBadge } from './library-item-badge';
import { useOpenLibraryItem } from './use-open-library-item';

interface ContextResultsProps {
  items: LibraryItem[];
  query: string;
  snippets?: Record<string, string>;
  favorites: ReadonlySet<number> | undefined;
}

function Match({ text, query }: { text: string; query: string }) {
  const match = findContextMatch(text, query);
  if (!match) return text;
  const { start, end } = match;
  return (
    <>
      {text.slice(0, start)}
      <mark className='bg-accent-orange/65 text-foreground rounded-sm'>{text.slice(start, end)}</mark>
      {text.slice(end)}
    </>
  );
}

export function ContextResults({ items, snippets, query, favorites }: ContextResultsProps) {
  const tx = useTx();
  const openItem = useOpenLibraryItem();
  const userLabel = useLabelUser();
  const [selected, setSelected] = useState<number | null>(null);
  const [limit, setLimit] = useState(30);
  const visible = items.slice(0, limit);
  const current = visible.find(item => item.id === selected);
  const item = current ?? items[0];
  if (!item) return null;
  const snippet = snippets?.[item.id];

  return (
    <div data-tour='library-table' className='flex min-h-0 grow text-base sm:text-sm'>
      <div id='library_data' className={cn('flex-1 min-w-0 overflow-y-auto py-3 lg:pr-4', current && 'max-lg:hidden')}>
        {visible.map(hit => (
          <button
            key={hit.id}
            type='button'
            className={cn(
              'block w-full cursor-pointer text-start p-3 rounded-lg mb-1 cc-hover-bg focus-outline wrap-anywhere',
              hit.id === item.id && 'lg:bg-accent-blue/35'
            )}
            aria-pressed={hit.id === item.id}
            onClick={event => (event.ctrlKey || event.metaKey ? openItem(hit, event) : setSelected(hit.id))}
          >
            <span className='flex gap-2 items-center font-medium'>
              <LibraryItemBadge type={hit.item_type} />
              <span className='line-clamp-2'>
                <Match text={hit.title || hit.alias} query={query} />
              </span>
            </span>
            <span className='block mt-1 text-sm sm:text-xs text-foreground/70'>
              {hit.alias} · {labelLibraryLocationPath(hit.location)}
            </span>
            {snippets?.[hit.id] ? (
              <span className='line-clamp-2 mt-1'>
                <Match text={snippets[hit.id]} query={query} />
              </span>
            ) : null}
          </button>
        ))}
        {visible.length < items.length ? (
          <Button text={tx('tx.lib.search.more')} className='my-3' onClick={() => setLimit(limit + 30)} />
        ) : null}
      </div>
      <section
        key={item.id}
        className={cn(
          'w-full lg:w-2/5 lg:border-l lg:pl-5 pt-4 pb-6 overflow-y-auto wrap-anywhere',
          !current && 'max-lg:hidden'
        )}
      >
        <Button className='lg:hidden mb-3' text={tx('tx.general.goBack')} onClick={() => setSelected(null)} />
        <div className='flex items-center justify-between'>
          <LibraryItemBadge type={item.item_type} />
          {favorites ? <FavoriteButton selected={favorites.has(item.id)} itemID={item.id} /> : null}
        </div>
        <h2 className='font-main text-left text-xl font-medium mt-3'>{item.title || item.alias}</h2>
        <p className='mt-1 text-foreground/70'>
          {item.alias} · {userLabel(item.owner)}
        </p>
        <p className='text-foreground/70 text-sm sm:text-xs mt-1'>{labelLibraryLocationPath(item.location)}</p>
        {item.description && item.description !== snippet ? (
          <p className='mt-4 whitespace-pre-wrap line-clamp-4'>{item.description}</p>
        ) : null}
        {snippet ? (
          <div className='mt-4 rounded-lg border border-border/70 bg-muted p-4'>
            <h3 className='text-sm sm:text-xs font-medium text-foreground/70 mb-2'>{tx('tx.lib.search.match')}</h3>
            <p className='whitespace-pre-wrap'>
              <Match text={snippet} query={query} />
            </p>
          </div>
        ) : null}
        <Button className='mt-4' colorSubmit text={tx('tx.lib.search.open')} onClick={event => openItem(item, event)} />
      </section>
    </div>
  );
}
