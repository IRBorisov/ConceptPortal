import { useTx } from '@/i18n/use-tx';

import { IconHide, IconImmutable, IconPrivate, IconProtected, IconPublic } from '@/components/icons';

export function HelpAccessEn() {
  const tx = useTx();
  return (
    <>
      <h1>{tx('tx.lib.access.plural')}</h1>
      <p>Content editing is performed by Editors and the Owner.</p>
      <p>Editing permissions and access settings is performed by the Owner.</p>
      <p>
        Access to content on the Portal may be restricted by the owner of each library object under an{' '}
        <b>access policy</b>.
      </p>
      <ul>
        <li>
          <IconPublic className='inline-icon icon-green' /> {tx('tx.lib.access.public')} —{' '}
          {tx('tx.lib.access.public.desc')}
        </li>
        <li>
          <IconProtected className='inline-icon icon-blue' /> {tx('tx.lib.access.protected')} —{' '}
          {tx('tx.lib.access.protected.desc')}
        </li>
        <li>
          <IconPrivate className='inline-icon icon-red' /> {tx('tx.lib.access.private')} —{' '}
          {tx('tx.lib.access.private.hint')}
        </li>
        <li>
          <IconHide className='inline-icon' /> hiding an object from the library list does not restrict access via a
          direct link
        </li>
        <li>
          <IconImmutable className='inline-icon' /> immutability mode guards against accidental edits
        </li>
      </ul>
      <p>
        Reading a derived schema requires access to every source schema, even if the result is public. This restriction
        does not apply to administrators.
      </p>
    </>
  );
}
