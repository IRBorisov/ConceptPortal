'use client';

import { useEffect, useEffectEvent } from 'react';
import { ErrorBoundary, type FallbackProps } from 'react-error-boundary';
import { useParams } from 'react-router';
import { z } from 'zod';

import { useTx } from '@/i18n';

import { urls, useConceptNavigation } from '@/app';
import { OssTabID } from '@/app/navigation/navigation-context';
import { tabQuerySchema } from '@/app/navigation/tab-query';
import { RecordLibraryVisit } from '@/features/library/components/record-library-visit';
import { ConstituentaTooltip } from '@/features/rsform/components/constituenta-tooltip';

import { isAxiosError } from '@/backend/api-transport';
import { TextURL } from '@/components/control';
import { useQueryStrings } from '@/hooks/use-query-strings';
import { useResetModification } from '@/hooks/use-reset-modification';
import { optionalQueryInteger } from '@/utils/query-integer';
import { rethrowIfStaleBundleError } from '@/utils/stale-bundle-error';

import { OperationTooltip } from '../../components/tooltip-oss-item';

import { OssEditState } from './oss-edit-state';
import { OssTabs } from './oss-tabs';

const paramsSchema = z.strictObject({
  id: optionalQueryInteger(),
  tab: tabQuerySchema(OssTabID, OssTabID.GRAPH)
});

export function OssPage() {
  useResetModification();

  const router = useConceptNavigation();
  const params = useParams();
  const query = useQueryStrings();

  const urlData = paramsSchema.parse({
    id: params.id,
    tab: query.get('tab')
  });

  const redirectToNotFound = useEffectEvent(function redirectToNotFound() {
    router.replace({ path: urls.page404, force: true });
  });

  useEffect(
    function redirectMissingOssId() {
      if (!urlData.id) {
        redirectToNotFound();
      }
    },
    [urlData.id]
  );

  if (!urlData.id) {
    return null;
  }

  return (
    <ErrorBoundary FallbackComponent={ProcessError}>
      <OperationTooltip />
      <ConstituentaTooltip />
      <OssEditState itemID={urlData.id}>
        <RecordLibraryVisit itemID={urlData.id} />
        <OssTabs activeTab={urlData.tab} />
      </OssEditState>
    </ErrorBoundary>
  );
}

// ====== Internals =========
function ProcessError({ error }: FallbackProps): React.ReactElement {
  const tx = useTx();
  rethrowIfStaleBundleError(error);

  if (isAxiosError(error) && error.response) {
    if (error.response.status === 404) {
      return (
        <div className='flex flex-col items-center p-2 mx-auto'>
          <p>{tx('tx.oss.notFound')}</p>
          <div className='flex justify-center'>
            <TextURL text={tx('tx.lib.library')} href='/library' />
          </div>
        </div>
      );
    } else if (error.response.status === 403) {
      return (
        <div className='flex flex-col items-center p-2 mx-auto'>
          <p>{tx('tx.lib.access.forbidden')}</p>
          <TextURL text={tx('tx.lib.library')} href='/library' />
        </div>
      );
    }
  }
  throw error;
}
