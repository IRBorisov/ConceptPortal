import { useTx } from '@/i18n';

import { MiniButton } from '@/components/control';
import { IconFavorite } from '@/components/icons';
import { cn } from '@/components/utils';

import { useSetFavorite } from '../../backend/use-personal-library';

export function FavoriteButton({ itemID, selected }: { itemID: number; selected: boolean }) {
  const tx = useTx();
  const { mutate, isPending } = useSetFavorite(itemID);

  return (
    <MiniButton
      tabIndex={0}
      className={cn(
        'focus-visible:ring-2 aria-busy:opacity-50 aria-busy:cursor-progress',
        selected && 'text-accent-orange-foreground'
      )}
      title={tx(selected ? 'tx.lib.favorite.remove' : 'tx.lib.favorite.add')}
      aria-pressed={selected}
      aria-disabled={isPending}
      aria-busy={isPending}
      icon={<IconFavorite size='1.125rem' className={selected ? 'fill-current' : undefined} />}
      onClick={event => {
        event.stopPropagation();
        if (!isPending) mutate(!selected);
      }}
    />
  );
}
