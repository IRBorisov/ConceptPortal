'use client';

import { useTx } from '@/i18n';

import { cn } from '@/components/utils';

import { type LibrarySearchMode } from '../../models/library-filter';
import { useLibrarySearchStore } from '../../stores/library-search';

interface SelectorSearchModeProps {
  className?: string;
}

export function SelectorSearchMode({ className }: SelectorSearchModeProps) {
  const tx = useTx();
  const value = useLibrarySearchStore(state => state.searchMode);
  const setSearchMode = useLibrarySearchStore(state => state.setSearchMode);

  const modes = [
    { id: 'metadata', label: tx('tx.lib.search.mode.metadata') },
    { id: 'context', label: tx('tx.lib.search.mode.context') }
  ] as const satisfies readonly { id: LibrarySearchMode; label: string }[];

  return (
    <div className={cn('flex gap-4', className)}>
      {modes.map(({ id, label }) => (
        <button
          key={id}
          type='button'
          aria-pressed={id === value}
          onClick={() => setSearchMode(id)}
          className={cn(
            'py-1.5 -mb-px cursor-pointer border-b-2 text-sm focus-outline',
            id === value
              ? 'border-primary text-primary font-medium'
              : 'border-transparent text-foreground/70 hover:text-foreground'
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
