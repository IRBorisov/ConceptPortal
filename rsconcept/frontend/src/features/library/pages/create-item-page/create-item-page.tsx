import { z } from 'zod';

import { useTx } from '@/i18n';
import { LibraryItemType } from '@rsconcept/domain/library';

import { urls } from '@/app/urls';
import { RequireAuth } from '@/features/auth/components/require-auth';

import { TextURL } from '@/components/control';
import { useQueryStrings } from '@/hooks/use-query-strings';
import { optionalQueryInteger } from '@/utils/query-integer';

import { FormCreateItem } from './form-create-item';

const paramsSchema = z.strictObject({
  modelFrom: optionalQueryInteger(),
  itemType: z
    .enum([LibraryItemType.RSFORM, LibraryItemType.RSMODEL, LibraryItemType.OSS])
    .nullish()
    .transform(v => v ?? undefined)
});

export function CreateItemPage() {
  const tx = useTx();
  const query = useQueryStrings();

  const parsed = paramsSchema.safeParse({
    modelFrom: query.get('modelFrom'),
    itemType: query.get('itemType')
  });

  if (!parsed.success) {
    return (
      <RequireAuth>
        <div className='flex flex-col items-center gap-3 px-6 py-8'>
          <h1>{tx('tx.lib.create.unknownType')}</h1>
          <p>{tx('tx.lib.create.unknownType.hint')}</p>
          <TextURL text={tx('tx.general.create')} href={urls.create_item} />
        </div>
      </RequireAuth>
    );
  }

  return (
    <RequireAuth>
      <FormCreateItem modelFrom={parsed.data.modelFrom} initialType={parsed.data.itemType} />
    </RequireAuth>
  );
}
