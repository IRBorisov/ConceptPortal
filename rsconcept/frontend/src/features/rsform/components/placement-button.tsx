import { useTx } from '@/i18n';
import { type RSForm } from '@rsconcept/domain/library';

import { urls, useConceptNavigation } from '@/app';
import { MiniSelectorOSS } from '@/features/library/components/mini-selector-oss';

import { MiniButton } from '@/components/control';
import { IconGraphInputs, IconSearch } from '@/components/icons';

import { useRsformDialogsStore } from '../dialogs/rsform-dialog-store';
import { useSchemaEdit } from '../pages/rsform-page/schema-edit-context';

interface PlacementProps {
  schema: RSForm;
  id: number;
}

export function DefinitionChainButton({ schema, id }: PlacementProps) {
  const tx = useTx();
  const showChain = useRsformDialogsStore(state => state.showDefinitionChain);
  const item = schema.cstByID.get(id);
  if (!item) return null;
  return (
    <MiniButton
      tabIndex={0}
      className='focus-outline'
      title={tx('tx.placement.chain')}
      icon={<IconGraphInputs size='1.25rem' className='icon-primary' />}
      onClick={event => showChain({ schema, item, trigger: event.currentTarget })}
    />
  );
}

export function PlacementButton({ schema, id }: PlacementProps) {
  const tx = useTx();
  const router = useConceptNavigation();
  const { activeVersion } = useSchemaEdit();
  if (!schema.oss.length || activeVersion || !schema.cstByID.has(id)) return null;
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
