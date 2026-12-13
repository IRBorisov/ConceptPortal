'use client';

import { useEffect, useEffectEvent } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { useParams } from 'react-router';
import { z } from 'zod';

import { useTx } from '@/i18n';

import { urls, useConceptNavigation } from '@/app';
import { RSModelTabID } from '@/app/navigation/navigation-context';
import { tabQuerySchema } from '@/app/navigation/tab-query';
import { RecordLibraryVisit } from '@/features/library/components/record-library-visit';
import { ConstituentaTooltip } from '@/features/rsform/components/constituenta-tooltip';

import { isAxiosError } from '@/backend/api-transport';
import { TextURL } from '@/components/control';
import { type ErrorData } from '@/components/info-error';
import { useQueryStrings } from '@/hooks/use-query-strings';
import { useResetModification } from '@/hooks/use-reset-modification';
import { optionalQueryInteger } from '@/utils/query-integer';
import { rethrowIfStaleBundleError } from '@/utils/stale-bundle-error';

import { ModelEditState } from './model-edit-state';
import { ModelTabs } from './model-tabs';

const paramsModel = z.strictObject({
  id: optionalQueryInteger(),
  tab: tabQuerySchema(RSModelTabID, RSModelTabID.CARD),
  activeID: optionalQueryInteger()
});

export function RSModelPage() {
  useResetModification();

  const router = useConceptNavigation();
  const params = useParams();
  const query = useQueryStrings();

  const urlData = paramsModel.parse({
    id: params.id,
    tab: query.get('tab'),
    activeID: query.get('active')
  });

  const redirectToNotFound = useEffectEvent(function redirectToNotFound() {
    router.replace({ path: urls.page404, force: true });
  });

  useEffect(
    function redirectMissingModelId() {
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
    <ErrorBoundary FallbackComponent={({ error }) => <ProcessError error={error as ErrorData} />}>
      <ConstituentaTooltip />
      <ModelEditState itemID={urlData.id}>
        <RecordLibraryVisit itemID={urlData.id} />
        <ModelTabs activeID={urlData.activeID} activeTab={urlData.tab} />
      </ModelEditState>
    </ErrorBoundary>
  );
}

// ====== Internals =========
function ProcessError({ error }: { error: ErrorData }): React.ReactElement | null {
  const tx = useTx();
  rethrowIfStaleBundleError(error);

  if (isAxiosError(error) && error.response) {
    if (error.response.status === 404) {
      return (
        <div className='flex flex-col items-center p-2 mx-auto'>
          <p>{tx('tx.model.notFound')}</p>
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
  throw error as Error;
}
