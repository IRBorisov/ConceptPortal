'use client';

import { useTx } from '@/i18n';

import { HelpTopic } from '@/features/help';
import { BadgeHelp } from '@/features/help/components/badge-help';
import { LibraryTourID } from '@/features/onboarding/tours/editor-tours';

import { MiniButton } from '@/components/control';
import { IconFolderEdit, IconFolderTree } from '@/components/icons';
import { cn } from '@/components/utils';

import { IconShowSubfolders } from '../../components/icon-show-subfolders';
import { labelLibraryLocationSegment } from '../../labels';
import { type LibraryCollection, useLibrarySearchStore } from '../../stores/library-search';

interface LocationBreadcrumbProps {
  className?: string;
  collection: LibraryCollection;
  count: number;
  onShowFolders: () => void;
  canRename: boolean;
  onRenameLocation: () => void;
}

export function LocationBreadcrumb({
  collection,
  count,
  onShowFolders,
  canRename,
  className,
  onRenameLocation
}: LocationBreadcrumbProps) {
  const tx = useTx();
  const location = useLibrarySearchStore(state => state.location);
  const setLocation = useLibrarySearchStore(state => state.setLocation);
  const subfolders = useLibrarySearchStore(state => state.subfolders);
  const toggleSubfolders = useLibrarySearchStore(state => state.toggleSubfolders);

  const labels = {
    all: tx('tx.lib.collection.all'),
    recent: tx('tx.lib.collection.recent'),
    favorites: tx('tx.lib.collection.favorites')
  };
  const segments = location.split('/').filter(Boolean);
  const crumbs = segments.map((segment, index) => ({
    label: labelLibraryLocationSegment(segment, index),
    path: '/' + segments.slice(0, index + 1).join('/')
  }));

  const current = crumbs.at(-1);

  return (
    <div className={cn('flex items-center gap-2', className)} data-tour='library-location'>
      <MiniButton
        data-tour='library-folders'
        className='shrink-0 focus-visible:ring-2 md:hidden'
        tabIndex={0}
        icon={<IconFolderTree size='1.375rem' />}
        title={tx('tx.lib.location.explorer')}
        onClick={onShowFolders}
      />
      <h1
        className={cn(
          'flex flex-col-reverse max-h-20 overflow-y-auto min-w-0',
          'font-main text-left text-lg sm:text-2xl font-medium tracking-tight'
        )}
      >
        <span className='flex flex-wrap items-center gap-x-2 shrink-0'>
          {crumbs.slice(0, -1).map(crumb => (
            <span
              key={crumb.path}
              className='inline-flex min-w-0 items-center gap-2 text-sm sm:text-base text-foreground/70 font-normal'
            >
              <button
                type='button'
                className='min-w-0 wrap-anywhere text-start hover:text-primary hover:underline cursor-pointer focus-outline'
                onClick={() => setLocation(crumb.path)}
              >
                {crumb.label}
              </button>
              <span className='text-muted-foreground'>/</span>
            </span>
          ))}
          <span aria-current={current ? 'location' : undefined} className='wrap-anywhere'>
            {current?.label ?? labels[collection]}
          </span>
        </span>
      </h1>
      <span className='text-sm text-muted-foreground tabular-nums' aria-live='polite'>
        {count}
      </span>
      <div className='cc-icons shrink-0 items-center'>
        <MiniButton
          className={cn(
            'grid size-8 place-items-center focus-visible:ring-2',
            'aria-pressed:bg-accent-green/40 aria-pressed:ring-1 aria-pressed:ring-constructive/50'
          )}
          title={subfolders ? tx('tx.lib.subfolder.visibility.on') : tx('tx.lib.subfolder.visibility.off')}
          aria-label={tx('tx.lib.subfolder.visibility.hint')}
          aria-pressed={subfolders}
          tabIndex={0}
          icon={<IconShowSubfolders value={subfolders} />}
          onClick={toggleSubfolders}
        />
        <MiniButton
          className='grid size-8 place-items-center focus-visible:ring-2'
          title={tx('tx.lib.location.edit.hint')}
          aria-label={tx('tx.lib.location.edit')}
          icon={<IconFolderEdit size='1.125rem' className='icon-primary' />}
          tabIndex={0}
          disabled={!canRename}
          onClick={onRenameLocation}
        />
      </div>
      <div className='ml-auto shrink-0'>
        <BadgeHelp
          topic={HelpTopic.UI_LIBRARY}
          tourID={LibraryTourID.INTRO}
          contentClass='text-sm'
          offset={5}
          place='bottom-end'
        />
      </div>
    </div>
  );
}
