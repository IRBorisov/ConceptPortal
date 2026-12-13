'use client';

import { useState } from 'react';

import { useTx } from '@/i18n';
import { type FolderNode, LocationHead } from '@rsconcept/domain/library';

import { useAuth } from '@/features/auth/backend/use-auth';
import { useLabelUser } from '@/features/users/backend/use-label-user';

import { MiniButton } from '@/components/control';
import { IconDropArrow, IconFolder, IconFolderClosed, IconFolderEmpty, IconFolderOpened } from '@/components/icons';
import { type Styling } from '@/components/props';
import { cn } from '@/components/utils';

import { useFolders } from '../backend/use-folders';
import { labelFolderNode } from '../labels';
import { parseOwnerFolderSegment, prioritizeCurrentUserFolderGroups } from '../models/user-folder-group';

interface SelectLocationProps extends Styling {
  /** Currently selected tree path (`FolderNode.getPath()`), including virtual owner segments when grouping. */
  value: string;
  /** Select a folder row (plain click). */
  onSelect: (target: FolderNode) => void;
  /** Optional Ctrl/Cmd-click handler (e.g. copy path). */
  onControlClick?: (target: FolderNode) => void;

  /** Stable prefix for list item keys. */
  prefix: string;
  /** Compact row height for dropdowns. */
  dense?: boolean;
  /**
   * Group personal `/U` folders by owner (admin library sidebar).
   * Owner nodes are labeled with the user name; keep off in pickers that write real locations.
   */
  groupUserFoldersByOwner?: boolean;
}

/**
 * Scrollable folder tree for the library location explorer and location pickers.
 * Supports fold/unfold, selection highlighting, and optional admin owner grouping under `/U`.
 */
export function SelectLocation({
  value,
  dense,
  prefix,
  onSelect,
  onControlClick,
  groupUserFoldersByOwner,
  className,
  style
}: SelectLocationProps) {
  const tx = useTx();
  const { user } = useAuth();
  const getUserLabel = useLabelUser();
  const { folders } = useFolders({ groupUserFoldersByOwner });
  const activeNode = folders.at(value);
  const items = groupUserFoldersByOwner
    ? prioritizeCurrentUserFolderGroups(folders.getTree(), user.id)
    : folders.getTree();
  const [tree, setTree] = useState(() => revealLocation(new Set<string>(), value));
  if (tree.value !== value) {
    // Navigation via breadcrumbs or a renamed folder also reveals the selected path.
    setTree(revealLocation(tree.expanded, value));
  }

  function toggleFolder(path: string, trigger?: HTMLButtonElement) {
    const expanded = new Set(tree.expanded);
    if (expanded.has(path)) {
      expanded.delete(path);
    } else {
      expanded.add(path);
      if (trigger && !dense) {
        // Wait for the new rows to extend the scroll area before revealing the first children.
        requestAnimationFrame(() => trigger.scrollIntoView({ block: 'nearest' }));
      }
    }
    setTree({ value, expanded });
  }

  function onClickRow(event: React.MouseEvent<Element>, target: FolderNode) {
    event.preventDefault();
    if (onControlClick && (event.ctrlKey || event.metaKey)) {
      onControlClick(target);
      return;
    }
    if (target === activeNode && !tree.expanded.has(value)) {
      toggleFolder(value);
    }
    onSelect(target);
  }

  function folderLabel(item: FolderNode): string {
    const userHead = LocationHead.USER.slice(1);
    if (groupUserFoldersByOwner && item.rank === 1 && item.parent?.text === userHead) {
      const ownerId = parseOwnerFolderSegment(item.text);
      if (ownerId !== null) {
        return getUserLabel(ownerId);
      }
    }
    return labelFolderNode(item);
  }

  const visible = visibleFolders(items, tree.expanded);
  return (
    <div className={cn('flex flex-col cc-scroll-y', className)} style={style}>
      {visible.map(item => {
        const path = item.getPath();
        const expanded = tree.expanded.has(path);
        const hasChildren = item.children.size > 0;
        const label = folderLabel(item);
        const ClosedIcon = item.filesInside ? IconFolderClosed : IconFolderEmpty;
        const LeafIcon = item.filesInside ? IconFolder : IconFolderEmpty;
        return (
          <div
            key={prefix + path}
            className={cn(
              'flex shrink-0 items-stretch cc-scroll-row cc-hover-bg cc-animate-color duration-fade',
              dense ? 'leading-4' : 'min-h-12 md:min-h-8 leading-5',
              !item.parent && 'font-controls text-muted-foreground',
              activeNode === item && 'cc-selected text-foreground'
            )}
            style={{ paddingLeft: `${Math.min(item.rank, 5) * (dense ? 0.5 : 0.875) + (dense ? 0.5 : 0.25)}rem` }}
          >
            {hasChildren ? (
              <MiniButton
                noPadding
                tabIndex={dense ? -1 : 0}
                aria-expanded={expanded}
                aria-description={label}
                className={cn(
                  'flex shrink-0 items-center gap-1 focus-visible:ring-2',
                  !dense && 'scroll-mb-20 max-md:w-12'
                )}
                icon={
                  <>
                    {!dense && (
                      <IconDropArrow size='0.875rem' className={cn('max-md:ml-auto', !expanded && '-rotate-90')} />
                    )}
                    {expanded ? (
                      <IconFolderOpened size='1rem' className='icon-green' />
                    ) : (
                      <ClosedIcon size='1rem' className='icon-primary' />
                    )}
                  </>
                }
                title={expanded ? tx('tx.lib.folder.collapse') : tx('tx.lib.folder.expand')}
                onClick={event => toggleFolder(path, event.currentTarget)}
              />
            ) : null}
            <button
              type='button'
              ref={!dense && activeNode === item ? revealSelectedFolder : undefined}
              tabIndex={dense ? -1 : 0}
              aria-current={activeNode === item ? 'location' : undefined}
              className={cn(
                'flex flex-1 min-w-0 gap-2 items-center text-start wrap-anywhere cursor-pointer focus-outline pr-2',
                !dense && 'scroll-my-12',
                item.parent ? 'py-1' : 'py-2',
                hasChildren ? 'pl-2' : !dense && 'pl-4.5 max-md:pl-8'
              )}
              onClick={event => onClickRow(event, item)}
            >
              {!hasChildren && <LeafIcon size='1rem' className='shrink-0 text-muted-foreground' />}
              {label}
            </button>
          </div>
        );
      })}
    </div>
  );
}

// The mobile explorer stays mounted while hidden. Reveal a restored selection when it becomes visible.
function revealSelectedFolder(button: HTMLButtonElement | null) {
  if (!button) return;
  const observer = new ResizeObserver(() => {
    if (button.clientHeight) button.scrollIntoView({ block: 'nearest' });
  });
  observer.observe(button);
  return () => observer.disconnect();
}

// Paths survive refreshed FolderNode instances and include virtual admin owner segments.
function revealLocation(previous: Set<string>, value: string) {
  const expanded = new Set(previous);
  for (let path = value; path; path = path.slice(0, path.lastIndexOf('/'))) {
    expanded.add(path);
  }
  return { value, expanded };
}

function visibleFolders(items: FolderNode[], expanded: Set<string>) {
  // getTree() visits parents first. A collapsed ancestor hides the whole branch.
  const open = new Set<FolderNode>();
  return items.filter(item => {
    if (item.parent && !open.has(item.parent)) return false;
    if (expanded.has(item.getPath())) open.add(item);
    return true;
  });
}
