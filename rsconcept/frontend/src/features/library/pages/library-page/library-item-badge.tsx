import { useTx } from '@/i18n';
import { LibraryItemType } from '@rsconcept/domain/library';

import { IndicatorPill } from '@/components/view/indicator-pill';

export function LibraryItemBadge({ type }: { type: LibraryItemType }) {
  const tx = useTx();
  const labels = {
    [LibraryItemType.RSFORM]: { color: 'blue', value: tx('tx.lib.schema.abbr'), title: tx('tx.schema') },
    [LibraryItemType.OSS]: { color: 'green', value: tx('tx.oss.abbr'), title: tx('tx.oss.short') },
    [LibraryItemType.RSMODEL]: { color: 'orange', value: tx('tx.model.short'), title: tx('tx.model') }
  } as const;
  return (
    <IndicatorPill
      {...labels[type]}
      icon={null}
      className='rounded-md border-0 px-2 py-1 font-main text-xs font-medium'
    />
  );
}
