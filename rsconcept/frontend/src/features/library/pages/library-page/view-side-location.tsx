'use client';

import { toast } from 'react-toastify';

import { useTx } from '@/i18n';
import { type FolderNode } from '@rsconcept/domain/library';

import { useAuth } from '@/features/auth/backend/use-auth';

import { IconFavorite, IconLibrary2, IconRecent } from '@/components/icons';
import { cn } from '@/components/utils';
import { usePreferencesStore } from '@/stores/preferences';
import { prefixes } from '@/utils/constants';

import { SelectLocation } from '../../components/select-location';
import { fromGroupedUserLocation, isUserLocation, toGroupedUserLocation } from '../../models/user-folder-group';
import { useLibrarySearchStore } from '../../stores/library-search';

interface ViewSideLocationProps {
  onNavigate: () => void;
  className?: string;
}

/**
 * Library sidebar folder explorer.
 * In staff admin mode, personal `/U` folders are grouped by owner; selection syncs `location` and `filterUser`.
 */
export function ViewSideLocation({ className, onNavigate }: ViewSideLocationProps) {
  const tx = useTx();
  const { user, isAnonymous } = useAuth();
  const adminMode = usePreferencesStore(state => state.adminMode);
  const groupUserFoldersByOwner = user.is_staff && adminMode;

  const location = useLibrarySearchStore(state => state.location);
  const setLocation = useLibrarySearchStore(state => state.setLocation);
  const filterUser = useLibrarySearchStore(state => state.filterUser);
  const setFilterUser = useLibrarySearchStore(state => state.setFilterUser);

  const collection = useLibrarySearchStore(state => state.collection);
  const setCollection = useLibrarySearchStore(state => state.setCollection);
  const sections = [
    { id: 'all', label: tx('tx.lib.collection.all'), icon: IconLibrary2 },
    { id: 'recent', label: tx('tx.lib.collection.recent'), icon: IconRecent },
    { id: 'favorites', label: tx('tx.lib.collection.favorites'), icon: IconFavorite }
  ] as const;
  const treeValue = groupUserFoldersByOwner ? toGroupedUserLocation(location, filterUser) : location;

  function handleSelectFolder(target: FolderNode) {
    onNavigate();
    const path = target.getPath();
    if (!groupUserFoldersByOwner) {
      setLocation(path);
      return;
    }
    const { location: nextLocation, ownerId } = fromGroupedUserLocation(path);
    setLocation(nextLocation);
    if (ownerId !== null) {
      setFilterUser(ownerId);
    } else if (isUserLocation(nextLocation)) {
      // Bare /U path without a user group — show all owners again.
      setFilterUser(null);
    }
  }

  function handleCopyPath(target: FolderNode) {
    const path = groupUserFoldersByOwner ? fromGroupedUserLocation(target.getPath()).location : target.getPath();
    navigator.clipboard
      .writeText(path)
      .then(() => toast.success(tx('tx.general.copy.toClipboard.success')))
      .catch(error => {
        toast.error(error instanceof Error ? error.message : tx('tx.general.copy.toClipboard.fail'));
        console.error(error);
      });
  }

  return (
    <div
      className={cn('border-r bg-muted pt-4', 'flex flex-col text-base sm:text-sm select-none', className)}
      data-tour='library-folders'
    >
      <nav className='flex flex-col gap-1 mx-2 pb-3 border-b mb-3'>
        {sections.map(({ id, label, icon: Icon }) =>
          isAnonymous && id !== 'all' ? null : (
            <button
              key={id}
              type='button'
              className={cn(
                'flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer focus-outline cc-hover-bg',
                !location &&
                  (isAnonymous || collection === id) &&
                  'bg-accent-blue/60 text-accent-blue-foreground font-medium'
              )}
              aria-pressed={!location && (isAnonymous || collection === id)}
              onClick={() => {
                setCollection(id);
                onNavigate();
              }}
            >
              <Icon size='1.125rem' />
              {label}
            </button>
          )
        )}
      </nav>
      <h2 className='px-4 pb-2 text-left font-main text-xs font-medium text-foreground/65 uppercase tracking-wider'>
        {tx('tx.lib.location.explorer')}
      </h2>
      <SelectLocation
        className='cc-scroll-left cc-scroll-stable px-2 [&>div]:rounded-md [&>div]:font-main [&>div]:text-foreground/80'
        value={treeValue}
        prefix={prefixes.folders_list}
        groupUserFoldersByOwner={groupUserFoldersByOwner}
        onSelect={handleSelectFolder}
        onControlClick={handleCopyPath}
      />
    </div>
  );
}
