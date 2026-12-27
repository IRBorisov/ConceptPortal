import { useState } from 'react';

import { useTx } from '@/i18n';
import { type RSForm } from '@rsconcept/domain/library';

import { urls, useConceptNavigation } from '@/app';
import { MiniSelectorOSS } from '@/features/library/components/mini-selector-oss';

import { MiniButton } from '@/components/control';
import { IconGraphInputs, IconSearch } from '@/components/icons';

import { useSchemaEdit } from '../pages/rsform-page/schema-edit-context';

import { DefinitionChain } from './definition-chain';

export function PlacementButton({ schema, id }: { schema: RSForm; id: number }) {
  const tx = useTx();
  const router = useConceptNavigation();
  const { activeVersion } = useSchemaEdit();
  const [showChain, setShowChain] = useState(false);
  const item = schema.cstByID.get(id);
  if (!item) return null;
  return (
    <>
      <MiniButton
        tabIndex={0}
        className='focus-outline'
        title={tx('tx.placement.chain')}
        icon={<IconGraphInputs size='1.25rem' className='icon-primary' />}
        onClick={() => setShowChain(true)}
      />
      {showChain ? <DefinitionChain schema={schema} item={item} onHide={() => setShowChain(false)} /> : null}
      {schema.oss.length && !activeVersion ? (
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
      ) : null}
    </>
  );
}
