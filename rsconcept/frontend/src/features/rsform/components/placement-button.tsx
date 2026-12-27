import { useTx } from '@/i18n';
import { type RSForm } from '@rsconcept/domain/library';

import { urls, useConceptNavigation } from '@/app';
import { MiniSelectorOSS } from '@/features/library/components/mini-selector-oss';

import { IconSearch } from '@/components/icons';

import { useSchemaEdit } from '../pages/rsform-page/schema-edit-context';

export function PlacementButton({ schema, id }: { schema: RSForm; id: number }) {
  const tx = useTx();
  const router = useConceptNavigation();
  const { activeVersion } = useSchemaEdit();
  if (!schema.oss.length || activeVersion) return null;
  return (
    <MiniSelectorOSS
      items={schema.oss}
      tabIndex={0}
      title={tx('tx.placement.open')}
      icon={<IconSearch size='1.25rem' className='icon-primary' />}
      onSelect={(event, oss) =>
        router.push({
          path: urls.oss(oss.id) + '?analysis=' + schema.id + '&constituent=' + id,
          newTab: event.ctrlKey || event.metaKey
        })
      }
    />
  );
}
