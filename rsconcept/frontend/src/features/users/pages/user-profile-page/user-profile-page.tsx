'use client';

import { Suspense } from 'react';

import { useTx } from '@/i18n';

import { RequireAuth } from '@/features/auth/components/require-auth';

import { Loader } from '@/components/loader';
import { TabLabel, TabList, TabPanel, Tabs } from '@/components/tabs';

import { EditorPassword } from './editor-password';
import { EditorProfile } from './editor-profile';
import { TabAgentActivity } from './tab-agent-activity';
import { TabApiKeys } from './tab-api-keys';

export function UserProfilePage() {
  const tx = useTx();
  return (
    <RequireAuth>
      <div className='flex flex-col py-2 mx-auto w-full min-w-0 max-w-5xl'>
        <h1 className='mb-2 select-none'>{tx('tx.general.user.profile')}</h1>
        <Tabs className='relative grid min-w-0 grid-cols-1' defaultIndex={0}>
          <TabList className='mb-2 mx-auto flex w-fit max-w-full divide-x border [&>[role=tab]]:text-foreground/75 max-sm:[&>[role=tab]]:text-base max-sm:[&>[role=tab]]:px-2'>
            <TabLabel label={tx('tx.agents.tab.account')} />
            <TabLabel label={tx('tx.agents.tab.keys')} />
            <TabLabel label={tx('tx.agents.tab.activity')} />
          </TabList>

          <TabPanel className='min-w-0'>
            <div className='mx-auto mt-2 grid max-w-sm gap-5 px-4 sm:max-w-2xl sm:grid-cols-2 sm:gap-8'>
              <EditorProfile />
              <EditorPassword />
            </div>
          </TabPanel>

          <TabPanel className='min-w-0'>
            <Suspense fallback={<Loader />}>
              <TabApiKeys />
            </Suspense>
          </TabPanel>

          <TabPanel className='min-w-0'>
            <Suspense fallback={<Loader />}>
              <TabAgentActivity />
            </Suspense>
          </TabPanel>
        </Tabs>
      </div>
    </RequireAuth>
  );
}
